"use client";

import type { ReactNode } from "react";
import type { InvoiceTemplateId } from "@/types/billing";

function PreviewCanvas({ bg = "#FFFFFF", children }: { bg?: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 180 232"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full block"
      aria-hidden="true"
    >
      <rect width="180" height="232" fill={bg} />
      {children}
    </svg>
  );
}

function Bar({
  x,
  y,
  w,
  h,
  fill,
  rx = 1,
  opacity,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  rx?: number;
  opacity?: number;
}) {
  return <rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} fillOpacity={opacity} />;
}

function ClientStub({ accent, y = 46, w2 = 48, w3 = 38 }: { accent: string; y?: number; w2?: number; w3?: number }) {
  return (
    <>
      <Bar x={14} y={y} w={26} h={3} fill={accent} />
      <Bar x={14} y={y + 6} w={w2} h={4.5} fill="#0F172A" />
      <Bar x={14} y={y + 13} w={w3} h={2.5} fill="#64748B" />
    </>
  );
}

function SplitTableHeader({
  y,
  leftFill,
  rightFill,
  leftLabelFill = "#FFFFFF",
  leftLabelW = 42,
}: {
  y: number;
  leftFill: string;
  rightFill: string;
  leftLabelFill?: string;
  leftLabelW?: number;
}) {
  return (
    <>
      <rect x="14" y={y} width="88" height="11" fill={leftFill} />
      <rect x="102" y={y} width="64" height="11" fill={rightFill} />
      <Bar x={20} y={y + 4} w={leftLabelW} h={3} fill={leftLabelFill} />
      <Bar x={110} y={y + 4} w={16} h={3} fill="#FFFFFF" />
      <Bar x={142} y={y + 4} w={18} h={3} fill="#FFFFFF" />
    </>
  );
}

function RightMetaLines({ y1, y2, y3, fill1, fill2, fill3, opacity2, opacity3 }: {
  y1: number; y2: number; y3: number;
  fill1: string; fill2: string; fill3: string;
  opacity2?: number; opacity3?: number;
}) {
  return (
    <>
      <Bar x={124} y={y1} w={42} h={6.5} rx={1.5} fill={fill1} />
      <Bar x={132} y={y2} w={34} h={2.5} fill={fill2} opacity={opacity2} />
      <Bar x={138} y={y3} w={28} h={2.5} fill={fill3} opacity={opacity3} />
    </>
  );
}

export function InvoiceTemplateMiniPreview({
  templateId,
}: {
  templateId: InvoiceTemplateId;
}) {
  if (templateId === "geometric-teal") {
    return (
      <PreviewCanvas>
        <path d="M 74 0 L 112 0 L 76 58 L 38 58 Z" fill="#6B7685" fillOpacity="0.32" />
        <path d="M 0 0 L 23 0 L 0 38 Z" fill="#38414D" />
        <path d="M 23 0 L 48 0 L 0 80 L 0 38 Z" fill="#006758" />
        <path d="M 48 0 L 75 0 L 0 124 L 0 80 Z" fill="#00A887" />
        <path d="M 0 26 L 146 26 L 126 58 L 0 58 Z" fill="#5A6577" />
        <path d="M 0 26 L 134 26 L 114 58 L 0 58 Z" fill="#222831" />
        <Bar x={12} y={36} w={11} h={11} rx={2.5} fill="#00A887" opacity={0.9} />
        <Bar x={28} y={37} w={54} h={4.5} rx={1.5} fill="#FFFFFF" />
        <Bar x={28} y={44} w={38} h={3} fill="#94A3B8" />
        <RightMetaLines y1={16} y2={29} y3={35} fill1="#00A887" fill2="#64748B" fill3="#94A3B8" />
        <Bar x={140} y={42} w={26} h={6} rx={3} fill="#00A887" opacity={0.16} />
        <Bar x={14} y={76} w={36} h={3.5} fill="#00A887" />
        <Bar x={116} y={76} w={16} h={3.5} fill="#00A887" />
        <Bar x={146} y={76} w={20} h={3.5} fill="#00A887" />
        <line x1="14" y1="84" x2="166" y2="84" stroke="#00A887" strokeWidth="1.5" />
        {[94, 110, 126].map((y, idx) => (
          <g key={y}>
            <Bar x={14} y={y} w={idx === 1 ? 66 : 76} h={4} fill="#1F262E" />
            <Bar x={14} y={y + 6} w={46} h={2.5} fill="#94A3B8" />
            <Bar x={114} y={y + 1} w={18} h={3.5} fill="#64748B" />
            <Bar x={144} y={y + 1} w={22} h={4} fill="#1F262E" />
            <line x1="14" y1={y + 12} x2="166" y2={y + 12} stroke="#E2E8F0" strokeWidth="1" />
          </g>
        ))}
        <ClientStub accent="#00A887" y={150} w2={46} w3={38} />
        <Bar x={112} y={150} w={22} h={3} fill="#94A3B8" />
        <Bar x={142} y={150} w={24} h={3.5} fill="#1F262E" />
        <line x1="108" y1="160" x2="166" y2="160" stroke="#00A887" strokeWidth="1.5" />
        <Bar x={108} y={166} w={20} h={5} fill="#00A887" />
        <Bar x={134} y={165} w={32} h={7} rx={1.5} fill="#00A887" />
        <Bar x={14} y={192} w={32} h={3.5} fill="#00A887" />
        <Bar x={14} y={199} w={76} h={2.5} fill="#94A3B8" />
        <Bar x={14} y={204} w={60} h={2.5} fill="#CBD5E1" />
        <path d="M 134 232 L 166 176 L 172 176 L 140 232 Z" fill="#5A6577" />
        <path d="M 140 232 L 172 176 L 180 176 L 180 188 L 152 232 Z" fill="#006758" />
        <path d="M 152 232 L 180 188 L 180 232 Z" fill="#00A887" />
      </PreviewCanvas>
    );
  }

  if (templateId === "executive-wave") {
    return (
      <PreviewCanvas>
        <path d="M 0 0 L 180 0 L 180 24 C 154 20, 128 18, 98 22 C 66 26, 34 32, 0 32 Z" fill="#23262B" />
        <path d="M 134 0 C 152 6, 166 10, 180 13 L 180 0 Z" fill="#383D46" />
        <path d="M 60 28 C 92 22, 124 19, 180 24 L 180 32 C 146 27, 108 25, 68 28 Z" fill="#8B8F96" />
        <path d="M 74 28 C 110 25, 146 27, 180 32 L 180 41 C 148 35, 114 29, 78 28 Z" fill="#CCD0D7" />
        <rect x="14" y="9" width="11" height="11" rx="2.5" fill="#EAA828" fillOpacity="0.25" stroke="#EAA828" strokeWidth="1" />
        <Bar x={29} y={10} w={48} h={4} fill="#FFFFFF" />
        <Bar x={29} y={16} w={34} h={2.5} fill="#EAA828" />
        <Bar x={126} y={9} w={14} h={2.5} fill="#EAA828" />
        <Bar x={126} y={13} w={22} h={2.5} fill="#E5E7EB" />
        <ClientStub accent="#64748B" y={46} w2={48} w3={38} />
        <RightMetaLines y1={45} y2={56} y3={62} fill1="#0F172A" fill2="#64748B" fill3="#94A3B8" />
        <SplitTableHeader y={76} leftFill="#EAA828" rightFill="#20232A" leftLabelFill="#0F172A" leftLabelW={38} />
        {[87, 102, 117].map((y, idx) => (
          <g key={y}>
            <rect x="14" y={y} width="152" height="15" fill={idx % 2 === 1 ? "#F1F3F7" : "#FFFFFF"} />
            <Bar x={20} y={y + 4} w={idx === 1 ? 58 : 68} h={3.5} fill="#0F172A" />
            <Bar x={20} y={y + 9} w={42} h={2.5} fill="#94A3B8" />
            <Bar x={110} y={y + 5} w={16} h={3.5} fill="#475569" />
            <Bar x={140} y={y + 5} w={20} h={4} fill="#0F172A" />
          </g>
        ))}
        <Bar x={104} y={144} w={24} h={3} fill="#64748B" />
        <Bar x={142} y={144} w={24} h={3} fill="#0F172A" />
        <Bar x={104} y={151} w={20} h={3} fill="#64748B" />
        <Bar x={144} y={151} w={22} h={3} fill="#0F172A" />
        <Bar x={100} y={160} w={66} h={14} rx={2} fill="#EAA828" />
        <Bar x={106} y={165} w={24} h={4} fill="#0F172A" />
        <Bar x={138} y={164.5} w={22} h={5} fill="#0F172A" />
        <line x1="14" y1="202" x2="166" y2="202" stroke="#E2E8F0" strokeWidth="1" />
        <Bar x={14} y={208} w={42} h={3.5} fill="#0F172A" />
        <Bar x={14} y={214} w={84} h={2.5} fill="#94A3B8" />
      </PreviewCanvas>
    );
  }

  if (templateId === "scarlet-modern") {
    return (
      <PreviewCanvas>
        <polygon points="0,0 74,0 96,38 0,38" fill="#1E2229" />
        <polygon points="74,0 180,0 180,38 96,38" fill="#E5252A" />
        <Bar x={12} y={12} w={12} h={12} rx={2.5} fill="#E5252A" />
        <Bar x={28} y={13} w={38} h={4} fill="#FFFFFF" />
        <Bar x={28} y={19} w={28} h={2.5} fill="#CBD5E1" />
        <RightMetaLines y1={10} y2={20} y3={25} fill1="#FFFFFF" fill2="#FFFFFF" fill3="#FFFFFF" opacity2={0.85} opacity3={0.75} />
        <ClientStub accent="#E5252A" y={48} w2={50} w3={38} />
        <SplitTableHeader y={73} leftFill="#E5252A" rightFill="#1E2229" />
        {[90, 106, 122].map((y, idx) => (
          <g key={y}>
            <Bar x={20} y={y} w={idx === 1 ? 56 : 68} h={3.5} fill="#0F172A" />
            <Bar x={20} y={y + 5.5} w={42} h={2.5} fill="#94A3B8" />
            <Bar x={110} y={y + 1} w={16} h={3.5} fill="#475569" />
            <Bar x={140} y={y + 1} w={20} h={3.5} fill="#0F172A" />
            <line x1="14" y1={y + 11.5} x2="166" y2={y + 11.5} stroke="#CBD5E1" strokeWidth="1" strokeDasharray="2 2" />
          </g>
        ))}
        <Bar x={14} y={144} w={24} h={3} fill="#475569" />
        <Bar x={14} y={150} w={44} h={7} rx={1.5} fill="#E5252A" />
        <Bar x={108} y={145} w={22} h={3} fill="#64748B" />
        <Bar x={142} y={145} w={24} h={3} fill="#0F172A" />
        <Bar x={108} y={152} w={18} h={3} fill="#64748B" />
        <Bar x={146} y={152} w={20} h={3} fill="#0F172A" />
        <Bar x={14} y={166} w={152} h={13} rx={2} fill="#E5252A" />
        <Bar x={20} y={170.5} w={22} h={4} fill="#FFFFFF" />
        <Bar x={134} y={170} w={26} h={5} fill="#FFFFFF" />
        <Bar x={14} y={190} w={34} h={3} fill="#E5252A" />
        <Bar x={14} y={196} w={82} h={2.5} fill="#94A3B8" />
        <polygon points="0,218 118,218 130,232 0,232" fill="#E5252A" />
        <polygon points="118,218 180,218 180,232 130,232" fill="#1E2229" />
        <Bar x={14} y={223.5} w={36} h={3} fill="#FFFFFF" opacity={0.9} />
        <Bar x={144} y={223.5} w={22} h={3} fill="#94A3B8" />
      </PreviewCanvas>
    );
  }

  if (templateId === "apex-orange") {
    return (
      <PreviewCanvas>
        <polygon points="0,0 70,0 93,30 0,30" fill="#F25C05" />
        <polygon points="77,0 86,0 112,35 103,35" fill="#F25C05" />
        <polygon points="86,0 180,0 180,38 116,38" fill="#111315" />
        <Bar x={12} y={9} w={10} h={10} rx={2} fill="#FFFFFF" opacity={0.2} />
        <Bar x={26} y={10} w={38} h={4} fill="#FFFFFF" />
        <Bar x={26} y={16} w={28} h={2.5} fill="#FFEDD5" />
        <RightMetaLines y1={9} y2={19} y3={24} fill1="#FFFFFF" fill2="#FFFFFF" fill3="#FFFFFF" opacity2={0.85} opacity3={0.75} />
        <ClientStub accent="#F25C05" y={46} w2={48} w3={36} />
        <rect x="14" y="72" width="152" height="11" fill="#F25C05" />
        <Bar x={20} y={76} w={44} h={3} fill="#FFFFFF" />
        <Bar x={110} y={76} w={16} h={3} fill="#FFFFFF" />
        <Bar x={142} y={76} w={18} h={3} fill="#FFFFFF" />
        <rect x="14" y="83" width="152" height="48" stroke="#CBD5E1" strokeWidth="1" fill="#FFFFFF" />
        {[99, 115].map((y) => (
          <line key={y} x1="14" y1={y} x2="166" y2={y} stroke="#CBD5E1" strokeWidth="1" />
        ))}
        {[30, 104, 136].map((x) => (
          <line key={x} x1={x} y1="83" x2={x} y2="131" stroke="#CBD5E1" strokeWidth="1" />
        ))}
        {[89, 105, 121].map((y, idx) => (
          <g key={y}>
            <Bar x={19} y={y} w={6} h={3.5} fill="#94A3B8" />
            <Bar x={35} y={y} w={idx === 1 ? 48 : 58} h={3.5} fill="#0F172A" />
            <Bar x={110} y={y} w={18} h={3.5} fill="#475569" />
            <Bar x={142} y={y} w={18} h={3.5} fill="#0F172A" />
          </g>
        ))}
        <Bar x={14} y={144} w={32} h={3.5} fill="#F25C05" />
        <Bar x={14} y={151} w={66} h={2.5} fill="#64748B" />
        <Bar x={14} y={156} w={60} h={2.5} fill="#94A3B8" />
        <Bar x={14} y={166} w={48} h={3} fill="#F25C05" />
        <Bar x={104} y={144} w={22} h={3} fill="#64748B" />
        <Bar x={142} y={144} w={24} h={3} fill="#0F172A" />
        <Bar x={104} y={151} w={18} h={3} fill="#64748B" />
        <Bar x={146} y={151} w={20} h={3} fill="#0F172A" />
        <Bar x={102} y={160} w={64} h={14} rx={2} fill="#F25C05" />
        <Bar x={108} y={165} w={20} h={4} fill="#FFFFFF" />
        <Bar x={138} y={164.5} w={22} h={5} fill="#FFFFFF" />
        <polygon points="0,218 112,218 124,232 0,232" fill="#F25C05" />
        <Bar x={14} y={223.5} w={40} h={3} fill="#FFFFFF" opacity={0.9} />
        <Bar x={144} y={223.5} w={22} h={3} fill="#94A3B8" />
      </PreviewCanvas>
    );
  }

  return (
    <PreviewCanvas bg="#111215">
      {([58, 63] as const).flatMap((cx) =>
        ([15, 20] as const).map((cy) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2" stroke="#FFFFFF" strokeWidth="1.2" />
        )),
      )}
      <Bar x={70} y={13} w={52} h={4} fill="#FFFFFF" />
      <Bar x={70} y={19} w={38} h={2.5} fill="#71717A" />
      <Bar x={56} y={29} w={68} h={8} rx={1.5} fill="#FFFFFF" />
      <path d="M14 48L18 52L14 56 M20 48L24 52L20 56 M26 48L30 52L26 56" stroke="#D9383A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <Bar x={36} y={46} w={38} h={4} fill="#FFFFFF" />
      <Bar x={36} y={53} w={30} h={2.5} fill="#71717A" />
      <line x1="88" y1="44" x2="88" y2="60" stroke="#D9383A" strokeOpacity="0.5" strokeWidth="1.2" />
      <Bar x={96} y={46} w={16} h={3} fill="#D9383A" />
      <Bar x={116} y={46} w={24} h={3} fill="#FFFFFF" />
      <Bar x={96} y={52} w={16} h={3} fill="#D9383A" />
      <Bar x={116} y={52} w={22} h={3} fill="#A1A1AA" />
      <path d="M166 48L162 52L166 56 M160 48L156 52L160 56 M154 48L150 52L154 56" stroke="#D9383A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="14" y="68" width="152" height="13" rx="6.5" stroke="#D9383A" strokeWidth="1.2" />
      <Bar x={22} y={73} w={44} h={3} fill="#D4D4D8" />
      <Bar x={134} y={70.5} w={28} h={8} rx={4} fill="#D9383A" />
      <Bar x={22} y={88} w={60} h={3.5} fill="#FFFFFF" />
      <Bar x={138} y={88} w={20} h={3.5} fill="#FFFFFF" />
      <Bar x={14} y={98} w={152} h={14} rx={7} fill="#D9383A" />
      <Bar x={22} y={103} w={66} h={4} fill="#FFFFFF" />
      <Bar x={136} y={103} w={22} h={4} fill="#FFFFFF" />
      <Bar x={22} y={118} w={54} h={3.5} fill="#FFFFFF" />
      <Bar x={138} y={118} w={20} h={3.5} fill="#FFFFFF" />
      <Bar x={104} y={136} w={22} h={3} fill="#A1A1AA" />
      <Bar x={142} y={136} w={24} h={3} fill="#FFFFFF" />
      <line x1="104" y1="144" x2="166" y2="144" stroke="#D9383A" strokeOpacity="0.4" strokeWidth="1" />
      <Bar x={104} y={149} w={20} h={5} fill="#D9383A" />
      <Bar x={132} y={148} w={34} h={7} rx={1.5} fill="#D9383A" />
      <rect x="14" y="168" width="152" height="34" rx="14" stroke="#D9383A" strokeWidth="1.2" />
      <Bar x={68} y={175} w={44} h={3.5} fill="#D9383A" />
      <Bar x={34} y={183} w={112} h={2.5} fill="#71717A" />
      <Bar x={46} y={189} w={88} h={2.5} fill="#52525B" />
      <rect x="0" y="218" width="180" height="14" fill="#D9383A" />
      {[18, 74, 130].map((x) => (
        <Bar key={x} x={x} y={223.5} w={32} h={3} fill="#FFFFFF" opacity={0.9} />
      ))}
    </PreviewCanvas>
  );
}
