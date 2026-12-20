import { teamMembers } from '@dinevina/shared'
import './about.css'
import { useRevealOnScroll } from './demoInitialData'
import duyPhoto from './assets/team/duy.webp'
import kienPhoto from './assets/team/kien.webp'
import ngocPhoto from './assets/team/ngoc.webp'
import nhanPhoto from './assets/team/nhan.webp'
import phongPhoto from './assets/team/phong.webp'

const CONTACT_EMAIL = 'hoangcaophong.work@gmail.com'

const memberPhotos: Record<string, { src: string; focus: string }> = {
  '24127486': { src: phongPhoto, focus: '50% 30%' },
  '24127294': { src: ngocPhoto, focus: '50% 22%' },
  '24127475': { src: nhanPhoto, focus: '50% 30%' },
  '24127068': { src: kienPhoto, focus: '52% 34%' },
  '24127160': { src: duyPhoto, focus: '60% 40%' },
}

const pillars = [
  { title: 'Khách hàng', text: 'Tìm nhà hàng theo khu vực, ngân sách và dịp; xem thực đơn, ưu đãi và đặt bàn hoặc đặt tiệc trong vài bước.' },
  { title: 'Đối tác nhà hàng', text: 'Quản lý thực đơn, khung giờ trống và yêu cầu đặt chỗ trên một bảng điều khiển trực quan, theo thời gian thực.' },
  { title: 'Quản trị viên', text: 'Duyệt đối tác, kiểm toán hoạt động và hỗ trợ người dùng để nền tảng luôn minh bạch, an toàn.' },
  { title: 'Gợi ý thông minh', text: 'Hệ gợi ý AI đề xuất địa điểm hợp khẩu vị và nhu cầu, kèm phương án dự phòng khi mô hình chưa sẵn sàng.' },
]

export default function AboutContent() {
  // App mounts its reveal observer while the session check is still pending, before this page exists.
  useRevealOnScroll('about')
  return (
    <section className="about-section about-v2">
      <div className="content-width">
        <a className="back-home-link" href="/">← Về trang chủ</a>

        <div className="about-overview" data-reveal>
          <div className="about-copy">
            <p className="eyebrow">Về DineVina</p>
            <h1>Nền tảng kết nối những bữa ăn đáng nhớ.</h1>
            <p>DineVina là nền tảng đặt bàn và đặt tiệc thông minh, kết nối thực khách với những nhà hàng phù hợp tại Việt Nam. Từ khám phá địa điểm, xem thực đơn, săn ưu đãi đến gửi yêu cầu đặt chỗ, mọi thứ diễn ra trên cùng một trải nghiệm liền mạch.</p>
            <p>Với nhà hàng, DineVina là kênh tiếp cận khách hàng mới, giúp giới thiệu không gian, quản lý thực đơn và tiếp nhận nhu cầu đặt bàn hay tổ chức sự kiện một cách chủ động.</p>
            <div className="about-actions">
              <a className="primary-button" href="/">Khám phá nhà hàng</a>
              <a className="ab-ghost-button" href="#lien-he">Liên hệ với nhóm</a>
            </div>
          </div>
          <div className="about-vision-card">
            <span className="vision-orbit orbit-one" />
            <span className="vision-orbit orbit-two" />
            <div className="vision-mark" aria-hidden="true">D</div>
            <p>Hệ thống đặt bàn<br />và tổ chức sự kiện</p>
            <div className="vision-stats">
              <span><b>03</b>Cổng người dùng</span>
              <span><b>05</b>Thành viên</span>
              <span><b>01</b>Hệ gợi ý AI</span>
            </div>
          </div>
        </div>

        <div className="ab-block" id="du-an">
          <div className="ab-heading" data-reveal>
            <div>
              <p className="eyebrow">Dự án</p>
              <h2>Một nền tảng, ba nhóm người dùng.</h2>
            </div>
            <p>DineVina được xây dựng trong học phần Nhập môn Công nghệ Phần mềm theo quy trình Scrum, gồm ứng dụng khách hàng, cổng đối tác và cổng quản trị dùng chung một hệ thống backend.</p>
          </div>
          <ol className="ab-pillars">
            {pillars.map((pillar, index) => (
              <li className="ab-pillar" data-reveal key={pillar.title}>
                <span className="ab-pillar-index">{String(index + 1).padStart(2, '0')}</span>
                <h3>{pillar.title}</h3>
                <p>{pillar.text}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="ab-block" id="doi-ngu">
          <div className="ab-heading" data-reveal>
            <div>
              <p className="eyebrow">Đội ngũ phát triển</p>
              <h2>Group 8 · CSC13002</h2>
            </div>
            <p>Năm thành viên, mỗi người dẫn dắt một mảng chuyên môn từ sản phẩm, dữ liệu, backend đến AI và vận hành, cùng chịu trách nhiệm cho chất lượng của DineVina.</p>
          </div>
          <ul className="ab-team">
            {teamMembers.map((member) => {
              const photo = memberPhotos[member.studentId]
              return (
                <li className="ab-member" data-reveal key={member.studentId}>
                  <div className="ab-member-photo">
                    {photo
                      ? <img src={photo.src} alt={`Ảnh chân dung ${member.name}`} loading="lazy" decoding="async" width="480" height="480" style={{ objectPosition: photo.focus }} />
                      : <span aria-hidden="true">{member.initials}</span>}
                    {member.leader && <span className="ab-leader-badge">Trưởng nhóm</span>}
                  </div>
                  <div className="ab-member-body">
                    <h3>{member.name}</h3>
                    <p>{member.role}</p>
                    <span>MSSV {member.studentId}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="ab-contact" id="lien-he" data-reveal>
          <div>
            <p className="eyebrow light">Liên hệ</p>
            <h2>Cùng trò chuyện với DineVina.</h2>
            <p>Bạn là nhà hàng muốn hợp tác, giảng viên cần trao đổi hay đơn giản muốn góp ý? Hãy gửi email cho nhóm, chúng tôi sẽ phản hồi sớm nhất có thể.</p>
          </div>
          <a className="ab-contact-mail" href={`mailto:${CONTACT_EMAIL}`}>
            <small>Email liên hệ</small>
            <strong>{CONTACT_EMAIL}</strong>
          </a>
        </div>
      </div>
    </section>
  )
}
