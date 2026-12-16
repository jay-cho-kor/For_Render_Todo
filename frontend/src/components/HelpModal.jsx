export default function HelpModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 540 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 className="modal-title" style={{ margin: 0 }}>📖 사용법</h2>
          <button onClick={onClose} style={{ fontSize: 18, opacity: 0.5 }}>×</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 13, lineHeight: 1.6 }}>
          <Section title="➕ 할 일 추가">
            <Row label="빠른 추가">일간 · TODO · 카테고리 입력창에 입력 후 Enter</Row>
            <Row label="상세 추가"><b>+ 추가</b> 버튼 → 모달에서 날짜·카테고리·태그·반복 등 설정</Row>
            <Row label="하위 추가">항목의 <b>+</b> 버튼 또는 상세 화면에서 추가</Row>
          </Section>

          <Section title="✏️ 편집 · 완료">
            <Row label="상세 보기">제목 클릭 → 메모 작성, 하위 할 일 관리, 편집</Row>
            <Row label="편집"><b>✎</b> 버튼 또는 상세 화면의 편집 선택</Row>
            <Row label="완료">체크박스 클릭 → 완료 항목은 목록 맨 아래로 이동</Row>
            <Row label="삭제">항목의 <b>×</b> 버튼</Row>
          </Section>

          <Section title="🗂️ 계층 구조 (드래그)">
            <Row label="하위로">대상 항목 위로 옮기면서 오른쪽으로 50px 이상 드래그</Row>
            <Row label="최상위로">하위 항목을 왼쪽으로 50px 이상 드래그</Row>
            <Row label="순서 변경">같은 레벨에서 위아래 드래그</Row>
          </Section>

          <Section title="📅 날짜 변경">
            <Row label="주간 · 월간">할 일을 다른 날짜 칸으로 드래그</Row>
            <Row label="정렬 순서">시간 없음 → 최상단, 시간 있음 → 시간순</Row>
          </Section>

          <Section title="⊞ 아이젠하워 매트릭스">
            <Row label="이동">드래그로 사분면 간 이동</Row>
            <Row label="Do (1사분면)">긴급 + 중요 → 즉시 처리</Row>
            <Row label="Schedule (2사분면)">중요 · 긴급하지 않음 → 계획</Row>
            <Row label="Delegate (3사분면)">긴급 · 중요하지 않음 → 위임</Row>
            <Row label="Eliminate (4사분면)">긴급하지도 중요하지도 않음</Row>
          </Section>

          <Section title="📂 카테고리 & 태그">
            <Row label="카테고리 보기">사이드바의 카테고리 클릭 → 해당 항목만 모아보기</Row>
            <Row label="색상 표시">오늘/주간/월간 뷰에서 카테고리 색상으로 항목 구분</Row>
            <Row label="검색">현재 보기의 제목 · 메모 · 태그를 검색</Row>
            <Row label="태그">추가 화면에서 생성 · 적용, 상단에서 필터링</Row>
          </Section>

          <Section title="🔁 반복 일정">
            <Row label="생성">추가 모달 → 반복 설정 (매일/매주/매월/매년)</Row>
            <Row label="수정 범위">이 항목만 / 선택한 날짜부터 이후 전체 / 모든 반복 항목</Row>
          </Section>
        </div>

        <div style={{ marginTop: 20, textAlign: 'right' }}>
          <button className="btn btn-primary" onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <div>
      <div style={{ fontWeight: 600, fontSize: 12, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{children}</div>
    </div>
  )
}

function Row({ label, children }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: 8 }}>
      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{label}</span>
      <span>{children}</span>
    </div>
  )
}
