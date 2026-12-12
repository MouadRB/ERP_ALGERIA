import { NextRequest, NextResponse } from "next/server";

type RouteParams = {
  route?: string[];
};

// Next.js 15: route params arrive as a Promise.
export async function GET(_request: NextRequest, { params }: { params: Promise<RouteParams> }) {
  const action = (await params).route?.[0] ?? "status";
  return NextResponse.json({ action, status: "ok" });
}

export async function POST(_request: NextRequest, { params }: { params: Promise<RouteParams> }) {
  const action = (await params).route?.[0] ?? "login";
  return NextResponse.json({ action, status: "ok" });
}
