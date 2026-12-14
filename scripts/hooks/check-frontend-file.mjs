#!/usr/bin/env bun
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const MAX_BYTES = 20 * 1024 // 20 KB
const WARN_LINES = 350
const TARGET_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.html'])
const IGNORED_SEGMENTS = [
  'node_modules/',
  'dist/',
  'build/',
  'coverage/',
  'playwright-report/',
  'test-results/',
  '.vite/',
  '.git/',
  '.agent/',
  '.agents/',
  '.claude/',
  '.cursor/',
  '.devin/',
  '.gemini/',
  '.windsurf/',
  'scripts/hooks/',
  'docs/',
]

function normalizeRelPath(filePath, projectDir) {
  const abs = path.isAbsolute(filePath) ? filePath : path.resolve(projectDir, filePath)
  const rel = path.relative(projectDir, abs).replaceAll('\\', '/')
  return { abs, rel }
}

function isTargetFile(relPath) {
  if (!relPath || relPath.startsWith('..')) return false
  const ext = path.extname(relPath).toLowerCase()
  if (!TARGET_EXTENSIONS.has(ext)) return false
  return !IGNORED_SEGMENTS.some((seg) => relPath === seg.slice(0, -1) || relPath.includes(`/${seg}`) || relPath.startsWith(seg))
}

function isTestFile(relPath) {
  return (
    relPath.includes('/tests/') ||
    relPath.includes('/tests-e2e/') ||
    /\.(spec|test)\.(js|jsx|ts|tsx|mjs|cjs)$/i.test(relPath) ||
    relPath.endsWith('playwright.config.ts') ||
    relPath.endsWith('vite.config.ts')
  )
}

function validateContent(relPath, content, previousBytes = null) {
  const errors = []
  const warnings = []
  const bytes = Buffer.byteLength(content, 'utf8')
  const kb = (bytes / 1024).toFixed(1)
  const ext = path.extname(relPath).toLowerCase()
  const testFile = isTestFile(relPath)

  // 1. File size limit (20 KB)
  if (bytes > MAX_BYTES) {
    if (previousBytes !== null && previousBytes > MAX_BYTES) {
      if (bytes >= previousBytes) {
        const prevKb = (previousBytes / 1024).toFixed(1)
        errors.push(
          `${relPath} is ${kb} KB (already over the 20 KB limit at ${prevKb} KB). Split/extract smaller modules instead of growing it further.`
        )
      } else {
        warnings.push(
          `${relPath} shrunk to ${kb} KB, but still exceeds the 20 KB limit. Continue splitting into smaller components/modules.`
        )
      }
    } else {
      errors.push(`${relPath} is ${kb} KB, exceeding the 20 KB (${MAX_BYTES} bytes) limit. Split into smaller components or modules.`)
    }
  }

  // 2. Security & XSS checks
  if (/\bdangerouslySetInnerHTML\b/.test(content)) {
    errors.push(`${relPath}: Avoid dangerouslySetInnerHTML to prevent XSS vulnerabilities.`)
  }
  if (/\beval\s*\(/.test(content) || /\bnew\s+Function\s*\(/.test(content)) {
    errors.push(`${relPath}: Avoid dynamic code execution (eval / new Function).`)
  }
  if (/\bdocument\.write\s*\(/.test(content)) {
    errors.push(`${relPath}: Avoid document.write().`)
  }

  // 3. HTML structural & UX checks
  if (ext === '.html') {
    if (!/<html\b[^>]*\blang\s*=/.test(content)) {
      errors.push(`${relPath}: <html> must declare a lang attribute (e.g. <html lang="vi">).`)
    }
    if (!/<meta\b[^>]*name=["']viewport["']/i.test(content)) {
      errors.push(`${relPath}: Missing <meta name="viewport" ...> for responsive UI.`)
    }
    if (!/<title\b[^>]*>[^<]+<\/title>/i.test(content)) {
      errors.push(`${relPath}: Missing non-empty <title> element.`)
    }
  }

  // 4. React / JSX / TSX Accessibility & UI/UX checks
  if ((ext === '.jsx' || ext === '.tsx') && !testFile) {
    if (/<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(content)) {
      errors.push(`${relPath}: <img> elements must include an alt attribute (alt="" for decorative images).`)
    }
    if (/tabIndex=\{?\s*[1-9]\d*\s*\}?/.test(content)) {
      errors.push(`${relPath}: Avoid positive tabIndex (> 0); preserve natural DOM focus order.`)
    }
    if (/outline:\s*['"]?(none|0)\b/i.test(content)) {
      errors.push(`${relPath}: Avoid removing keyboard focus outlines inline (outline: none/0).`)
    }
    if (/<(div|span)\b(?=[^>]*\bonClick\s*=)(?![^>]*\b(role|tabIndex|onKeyDown|onKeyUp|onKeyPress)\s*=)[^>]*>/i.test(content)) {
      errors.push(`${relPath}: Interactive <div>/<span> with onClick should use <button> or include role, tabIndex, and keyboard handlers.`)
    }

    const lineCount = content.split('\n').length
    if (lineCount > WARN_LINES) {
      warnings.push(`${relPath} has ${lineCount} lines (>${WARN_LINES}). Consider extracting sub-components or hooks.`)
    }

    const lines = content.split('\n')
    const missingButtonType = lines.some((line) => /<button\b(?![^>]*\btype\s*=)[^>]*>/.test(line))
    if (missingButtonType) {
      warnings.push(`${relPath}: Prefer explicit type="button" (or type="submit") on <button> elements.`)
    }
  }

  // 5. General JS/TS hygiene
  if (!testFile && (ext === '.js' || ext === '.jsx' || ext === '.ts' || ext === '.tsx' || ext === '.mjs' || ext === '.cjs')) {
    if (/\bconsole\.log\s*\(/.test(content)) {
      warnings.push(`${relPath}: Remove debug console.log() statements before committing.`)
    }
    if (/@ts-ignore\b|@ts-nocheck\b/.test(content)) {
      errors.push(`${relPath}: Do not use @ts-ignore or @ts-nocheck; fix the underlying type instead.`)
    }
  }

  return { errors, warnings }
}

function applySimulatedEdit(original, oldString, newString, replaceAll) {
  if (!oldString) return null
  if (replaceAll) {
    return original.split(oldString).join(newString)
  }
  const idx = original.indexOf(oldString)
  if (idx === -1) return null
  return original.slice(0, idx) + newString + original.slice(idx + oldString.length)
}

function extractTargetFromPayload(payload) {
  const input = payload.tool_input || payload.tool_info || payload
  const filePath = input.file_path || input.path || input.TargetFile || payload.file_path
  if (!filePath || typeof filePath !== 'string') return null

  const toolName = String(payload.tool_name || payload.agent_action_name || payload.hook_event_name || 'edit')
  return { toolName, filePath, input }
}

function computeNextContent(abs, exists, input, isPostEdit = false) {
  if (typeof input.content === 'string') return input.content
  if (typeof input.CodeContent === 'string') return input.CodeContent
  if (typeof input.new_content === 'string') return input.new_content
  if (typeof input.newContent === 'string') return input.newContent

  if (!exists) return null
  let content = fs.readFileSync(abs, 'utf8')

  if (Array.isArray(input.edits)) {
    if (input.edits.length === 1 && (input.edits[0]?.old_content === '' || input.edits[0]?.old_string === '')) {
      const replacement = input.edits[0]?.new_string ?? input.edits[0]?.new_content
      if (typeof replacement === 'string') return replacement
    }
    let modified = false
    for (const step of input.edits) {
      if (!step) continue
      const oldText = typeof step.old_string === 'string'
        ? step.old_string
        : typeof step.old_content === 'string'
          ? step.old_content
          : null
      const newText = step.new_string ?? step.new_content ?? ''
      if (oldText === null) continue
      const updated = applySimulatedEdit(content, oldText, newText, Boolean(step.replace_all))
      if (updated !== null) {
        content = updated
        modified = true
      }
    }
    return modified ? content : null
  }

  const oldText = typeof input.old_string === 'string'
    ? input.old_string
    : typeof input.old_content === 'string'
      ? input.old_content
      : null
  if (oldText !== null) {
    return applySimulatedEdit(content, oldText, input.new_string ?? input.new_content ?? '', Boolean(input.replace_all))
  }

  if (typeof input.TargetContent === 'string' && typeof input.ReplacementContent === 'string') {
    return applySimulatedEdit(content, input.TargetContent, input.ReplacementContent, Boolean(input.AllowMultiple))
  }

  // Fallback only for post-edit hooks (e.g. Cursor afterFileEdit) where file is already written on disk
  return isPostEdit ? content : null
}

function emitHookResult(mode, rel, toolName, errors, warnings) {
  if (errors.length > 0) {
    const reason = `Frontend hook blocked ${toolName} on ${rel}:\n- ${errors.join('\n- ')}`
    if (mode === 'gemini') {
      process.stdout.write(JSON.stringify({ decision: 'deny', reason }) + '\n')
      process.exit(0)
    }
    if (mode === 'cursor') {
      process.stderr.write(`${reason}\n`)
      process.stdout.write(JSON.stringify({ permission: 'deny', agent_message: reason }) + '\n')
      process.exit(2)
    }
    if (mode === 'windsurf') {
      process.stderr.write(`${reason}\n`)
      process.exit(2)
    }
    // devin / claude / antigravity
    process.stderr.write(`${reason}\n`)
    process.stdout.write(JSON.stringify({ decision: 'block', reason }) + '\n')
    process.exit(2)
  }

  if (warnings.length > 0) {
    const msg = `Frontend hook warnings for ${rel}:\n- ${warnings.join('\n- ')}`
    if (mode === 'gemini') {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'BeforeTool', additionalContext: msg } }) + '\n')
      process.exit(0)
    }
    if (mode === 'cursor') {
      process.stdout.write(JSON.stringify({ additional_context: msg }) + '\n')
      process.exit(0)
    }
    if (mode === 'agent') {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: msg } }) + '\n')
      process.exit(0)
    }
  } else if (mode === 'gemini' || mode === 'cursor') {
    process.stdout.write('{}\n')
  }

  process.exit(0)
}

function runAgentHook(mode) {
  const projectDir =
    process.env.DEVIN_PROJECT_DIR ||
    process.env.CLAUDE_PROJECT_DIR ||
    process.env.GEMINI_PROJECT_DIR ||
    process.cwd()

  const raw = fs.readFileSync(0, 'utf8').trim()
  if (!raw) {
    if (mode === 'gemini' || mode === 'cursor') process.stdout.write('{}\n')
    process.exit(0)
  }

  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    if (mode === 'gemini' || mode === 'cursor') process.stdout.write('{}\n')
    process.exit(0)
  }

  const extracted = extractTargetFromPayload(payload)
  if (!extracted) {
    if (mode === 'gemini' || mode === 'cursor') process.stdout.write('{}\n')
    process.exit(0)
  }

  const { toolName, filePath, input } = extracted
  const { abs, rel } = normalizeRelPath(filePath, projectDir)
  if (!isTargetFile(rel)) {
    if (mode === 'gemini' || mode === 'cursor') process.stdout.write('{}\n')
    process.exit(0)
  }

  const exists = fs.existsSync(abs)
  const previousBytes = exists ? fs.statSync(abs).size : null
  const isPostEdit = payload.hook_event_name === 'afterFileEdit' || toolName === 'afterFileEdit'
  const nextContent = computeNextContent(abs, exists, input, isPostEdit)

  if (nextContent === null) {
    if (mode === 'gemini' || mode === 'cursor') process.stdout.write('{}\n')
    process.exit(0)
  }

  const { errors, warnings } = validateContent(rel, nextContent, previousBytes)
  emitHookResult(mode, rel, toolName, errors, warnings)
}

function gitOutput(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

function getHeadFileSize(relPath, cwd) {
  try {
    const buf = execFileSync('git', ['show', `HEAD:${relPath}`], { cwd, stdio: ['ignore', 'pipe', 'ignore'] })
    return buf.byteLength
  } catch {
    return null
  }
}

function runStaged() {
  const cwd = process.cwd()
  const stagedRaw = gitOutput(['diff', '--cached', '--name-only', '--diff-filter=ACM', '-z'], cwd)
  const files = stagedRaw.split('\0').filter(Boolean).filter(isTargetFile)
  if (files.length === 0) process.exit(0)

  const allErrors = []
  const allWarnings = []

  for (const rel of files) {
    const content = execFileSync('git', ['show', `:${rel}`], { cwd, encoding: 'utf8' })
    const prevBytes = getHeadFileSize(rel, cwd)
    const { errors, warnings } = validateContent(rel, content, prevBytes)
    allErrors.push(...errors)
    allWarnings.push(...warnings)
  }

  if (allWarnings.length > 0) {
    process.stderr.write(`[frontend-hook] Warnings:\n- ${allWarnings.join('\n- ')}\n`)
  }
  if (allErrors.length > 0) {
    process.stderr.write(`[frontend-hook] Blocked commit:\n- ${allErrors.join('\n- ')}\n`)
    process.exit(1)
  }
  process.exit(0)
}

function collectFiles(targetPath, projectDir, out = []) {
  const abs = path.isAbsolute(targetPath) ? targetPath : path.resolve(projectDir, targetPath)
  if (!fs.existsSync(abs)) return out
  const stat = fs.statSync(abs)
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(abs)) {
      if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue
      collectFiles(path.join(abs, entry), projectDir, out)
    }
  } else {
    const rel = path.relative(projectDir, abs).replaceAll('\\', '/')
    if (isTargetFile(rel)) out.push({ abs, rel })
  }
  return out
}

function runCheck(paths) {
  const projectDir = process.cwd()
  const targets = paths.flatMap((p) => collectFiles(p, projectDir))
  const allErrors = []
  const allWarnings = []

  for (const { abs, rel } of targets) {
    const content = fs.readFileSync(abs, 'utf8')
    const { errors, warnings } = validateContent(rel, content, null)
    allErrors.push(...errors)
    allWarnings.push(...warnings)
  }

  if (allWarnings.length > 0) {
    process.stdout.write(`Warnings (${allWarnings.length}):\n- ${allWarnings.join('\n- ')}\n`)
  }
  if (allErrors.length > 0) {
    process.stderr.write(`Errors (${allErrors.length}):\n- ${allErrors.join('\n- ')}\n`)
    process.exit(1)
  }
  process.stdout.write(`Checked ${targets.length} file(s): no blocking issues.\n`)
  process.exit(0)
}

const args = process.argv.slice(2)
if (args.includes('--devin-hook') || args.includes('--agent-hook')) {
  runAgentHook('agent')
} else if (args.includes('--gemini-hook')) {
  runAgentHook('gemini')
} else if (args.includes('--cursor-hook')) {
  runAgentHook('cursor')
} else if (args.includes('--windsurf-hook')) {
  runAgentHook('windsurf')
} else if (args.includes('--staged')) {
  runStaged()
} else {
  runCheck(args.length > 0 ? args : ['frontend/src', 'frontend/index.html'])
}
