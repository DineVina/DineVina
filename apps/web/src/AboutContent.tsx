import { teamMembers } from '@dinevina/shared'
import { useT } from './i18n'

export default function AboutContent() {
  const { t } = useT()

  return (
    <section className="about-section">
      <div className="content-width">
        <a className="back-home-link" href="/">{t('about.back')}</a>
        <div className="about-overview" data-reveal>
          <div className="about-copy">
            <p className="eyebrow">{t('about.eyebrow')}</p>
            <h1>{t('about.title')}</h1>
            <p>{t('about.p1')}</p>
            <p>{t('about.p2')}</p>
            <div className="about-pill-row">
              <span>{t('about.pill1')}</span>
              <span>{t('about.pill2')}</span>
              <span>{t('about.pill3')}</span>
            </div>
          </div>
          <div className="about-vision-card">
            <span className="vision-orbit orbit-one" />
            <span className="vision-orbit orbit-two" />
            <div className="vision-mark">D</div>
            <p>Smart Restaurant Reservation<br />&amp; Event Booking System</p>
            <div className="vision-stats">
              <span><b>03</b>{t('about.stat1')}</span>
              <span><b>11</b>{t('about.stat2')}</span>
              <span><b>04</b>{t('about.stat3')}</span>
            </div>
          </div>
        </div>

        <div className="team-heading" data-reveal>
          <div>
            <p className="eyebrow">{t('about.teamEyebrow')}</p>
            <h2>Group 8 · CSC13002</h2>
          </div>
          <p>{t('about.teamBody')}</p>
        </div>
        <div className="team-grid">
          {teamMembers.map((member, index) => (
            <article className="team-card" data-reveal key={member.studentId}>
              <div className={`team-avatar avatar-${index + 1}`}>{member.initials}</div>
              <div>
                <h3>{member.name}</h3>
                <p>{member.role}</p>
                <span>{member.studentId}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
