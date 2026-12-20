# Frontend deployment on Vercel

The `guthib/dinevina-web` Vercel project is connected to `nhankun2006/DineVina`. Its root directory is `frontend`, its framework preset is Vite, and `dev` is its production branch. Vercel's GitHub integration builds preview deployments for branches and promotes successful `dev` deployments to the production URL, https://dinevina-web.vercel.app. Pull requests should be reviewed and merged into `dev` before release.

The project uses the ignored build command in `frontend/vercel.json` to compare the frontend directory with the last successful deployment for the same branch. If there are no changes, Vercel cancels that build. If the previous SHA is unavailable, such as on a new branch or when it is missing from the shallow clone, the command returns 1 to run the build instead of propagating a Git error and failing the deployment. Canceled builds can still count towards Vercel build limits. Both frontend and backend pipelines run when their respective inputs change.

Vercel forwards `/api/*` to `http://15.134.77.76:8080/api/*` and rewrites `/gioi-thieu` to the SPA entry point. The backend remains on EC2; the Vercel-to-EC2 connection is HTTP and should be upgraded to HTTPS when a backend TLS endpoint is available. If the backend address changes, update `frontend/vercel.json` and deploy the change. Local Vite development retains its existing `/api` proxy.

To verify a deployment, check the Vercel project and GitHub PR checks, open `/` and `/gioi-thieu`, and request `/api/health`. Vercel project settings and the GitHub App must retain access to this repository. Do not commit `.vercel/` or local environment files.
