// 점검 흐름의 단계 막대(시안 05~07, 09~11의 "1 / 3"). 화면 머리줄(ScreenHeader)이 그린다.
// 단계를 화면 안에 적지 않고 흐름(App, PayslipFlow)이 넘긴다: 확인·결과 화면은 단계가 없는 흐름
// (계약 내용 고치기, 저장한 대조 결과 보기)도 같이 써서, 화면에 적으면 거기에도 "2 / 3"이 뜬다.
// 그리는 코드와 떨어져 있어야 테스트할 수 있다(check-chooser-text.ts와 같은 방식).

export type FlowStep = {
  at: number; // 지금 단계. 1부터
  of: number; // 전체 단계 수
  label: string; // 단계 이름. 화면에는 적지 않는다(바로 위 화면 제목이 이미 단계 이름이다)
};

// 근로계약서 점검. 샘플 체험도 같은 세 화면이라 같은 값을 쓴다
export const CONTRACT_STEPS = {
  upload: { at: 1, of: 3, label: "사진 올리기" },
  confirm: { at: 2, of: 3, label: "읽은 내용 확인" },
  result: { at: 3, of: 3, label: "점검 결과" },
} as const satisfies Record<string, FlowStep>;

// 급여명세서 대조. 시안의 1단계는 "가게 고르고 올리기"인데, 가게는 이 화면이 아니라 점검 탭 고르기 화면과 마이에서 고른다
export const PAYSLIP_STEPS = {
  upload: { at: 1, of: 3, label: "사진 올리기" },
  confirm: { at: 2, of: 3, label: "읽은 내용 확인" },
  result: { at: 3, of: 3, label: "대조 결과" },
} as const satisfies Record<string, FlowStep>;

// 막대 밑에 보이는 글씨. 시안의 "1 / 3 · 사진 올리기"에서 이름은 뺐다(위 제목 "계약서 사진 올리기"와 같은 말)
export function stepCaption(step: FlowStep): string {
  return `${step.at} / ${step.of}`;
}

// 화면 낭독기가 읽는 말. "1 / 3"은 "1 슬래시 3"으로 읽힌다
export function stepSpoken(step: FlowStep): string {
  return `${step.of}단계 중 ${step.at}단계`;
}
