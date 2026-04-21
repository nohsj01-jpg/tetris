import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const data = await request.json();
    const API_URL = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;

    if (!API_URL) {
      return NextResponse.json({ error: 'Config missing: URL not found' }, { status: 500 });
    }

    // 파라미터 조립
    const params = new URLSearchParams();
    if (data.name) params.append('name', data.name);
    if (data.finishtime) params.append('finishtime', data.finishtime);
    params.append('_cb', Date.now().toString());

    const finalUrl = `${API_URL}?${params.toString()}`;

    console.log('Sending to Google:', finalUrl);

    const response = await fetch(finalUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      },
      redirect: "follow",
      cache: "no-store"
    });

    // Google Apps Script로부터 JSON 데이터를 직접 받음
    const result = await response.json();
    console.log('Google Response:', JSON.stringify(result, null, 2));

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('API Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
