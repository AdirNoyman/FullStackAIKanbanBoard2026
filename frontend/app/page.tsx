"use client";

import dynamic from "next/dynamic";

const BoardPage = dynamic(() => import("@/components/BoardPage"), { ssr: false });

export default function Home() {
  return <BoardPage />;
}
