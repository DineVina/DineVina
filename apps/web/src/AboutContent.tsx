import { teamMembers } from '@dinevina/shared'

export default function AboutContent() {
  return (
    <section className="about-section">
      <div className="content-width">
        <a className="back-home-link" href="/">← Về trang chủ</a>
        <div className="about-overview" data-reveal>
          <div className="about-copy">
            <p className="eyebrow">Về DineVina</p>
            <h1>Nền tảng kết nối những bữa ăn đáng nhớ.</h1>
            <p>DineVina là nền tảng đặt bàn và đặt tiệc thông minh, kết nối thực khách với các nhà hàng phù hợp tại Việt Nam. Khách hàng có thể khám phá địa điểm, xem thực đơn và ưu đãi, tìm không gian theo nhu cầu rồi gửi yêu cầu đặt chỗ trên cùng một trải nghiệm.</p>
            <p>Với đối tác nhà hàng, DineVina mở ra một kênh tiếp cận khách hàng mới, hỗ trợ giới thiệu không gian, quản lý thông tin thực đơn và tiếp nhận nhu cầu đặt bàn hoặc tổ chức sự kiện.</p>
            <div className="about-pill-row">
              <span>Khám phá nhà hàng</span>
              <span>Đặt bàn & đặt tiệc</span>
              <span>Gợi ý thông minh</span>
            </div>
          </div>
          <div className="about-vision-card">
            <span className="vision-orbit orbit-one" />
            <span className="vision-orbit orbit-two" />
            <div className="vision-mark">D</div>
            <p>Smart Restaurant Reservation<br />& Event Booking System</p>
            <div className="vision-stats">
              <span><b>03</b>Nhóm người dùng</span>
              <span><b>11</b>Nhóm chức năng</span>
              <span><b>04</b>Giai đoạn AI</span>
            </div>
          </div>
        </div>

        <div className="team-heading" data-reveal>
          <div>
            <p className="eyebrow">Đội ngũ phát triển</p>
            <h2>Group 8 · CSC13002</h2>
          </div>
          <p>Năm thành viên cùng làm việc theo định hướng full-stack, mỗi người dẫn dắt một mảng chuyên môn và cùng chịu trách nhiệm cho chất lượng sản phẩm.</p>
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
