import { Backpack, Calculator, CalendarCheck, Clock, Coffee, Coins, FileText, Receipt, Sigma, Sprout, type LucideIcon } from "lucide-react";
import type { RuleId } from "@/rules";
import type { PayslipRuleId } from "@/rules/payslip";

// 점검 항목별 아이콘. 랜딩 페이지와 결과 화면이 같이 쓴다.
export const RULE_ICON: Record<RuleId, LucideIcon> = {
  R1: Coins,
  R2: Sprout,
  R3: CalendarCheck,
  R4: Coffee,
  R5: FileText,
  R7: Backpack,
};

// 급여명세서 대조 항목별 아이콘. 계약서 점검과 같은 주제(시급, 주휴수당, 필수 기재사항)는 같은 아이콘을 쓴다.
export const PAYSLIP_ICON: Record<PayslipRuleId, LucideIcon> = {
  P1: Coins,
  P2: Calculator,
  P3: CalendarCheck,
  P4: Clock,
  P5: Sigma,
  P6: Receipt,
  P7: FileText,
};
