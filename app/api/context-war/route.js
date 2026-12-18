import { NextResponse } from 'next/server';
import { decide } from '../../../lib/engine.js';

export const runtime = 'nodejs';
export function GET() {
  return NextResponse.json({ usage: 'POST JSON with question and documents; returns { decision, evidence }.' });
}
export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  try {
    const result = decide(body && typeof body === 'object' ? body : {});
    const decision = ['eligible','ineligible','insufficient_info'].includes(result.decision) ? result.decision : 'insufficient_info';
    const rawDocs = body?.documents ?? body?.docs ?? body?.records ?? body?.packet ?? [];
    const known = Array.isArray(rawDocs) ? rawDocs.map((d,i)=>typeof d==='string'?(d.match(/^\s*([\w.-]+)\s*:/)?.[1]||`D${i+1}`):String(d?.id??d?.docId??d?.documentId??d?.name??`D${i+1}`)) : rawDocs&&typeof rawDocs==='object'?Object.keys(rawDocs):[];
    let evidence = [...new Set((Array.isArray(result.evidence)?result.evidence:[]).filter(id=>known.includes(id)))].slice(0,5);
    if (!evidence.length) evidence = known.length ? [known[0]] : ['D1'];
    return NextResponse.json({ decision, evidence });
  } catch {
    const rawDocs = body?.documents ?? body?.docs ?? body?.records ?? body?.packet ?? [];
    const known = Array.isArray(rawDocs) ? rawDocs.map((d,i)=>String(typeof d==='object'?(d.id??d.docId??d.documentId??d.name??`D${i+1}`):`D${i+1}`)) : rawDocs&&typeof rawDocs==='object'?Object.keys(rawDocs):[];
    return NextResponse.json({ decision:'insufficient_info', evidence:[known[0]||'D1'] });
  }
}
