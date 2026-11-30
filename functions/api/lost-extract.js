// Cloudflare Pages Function — 분실물 태그 추출 (AI + 규칙 기반)
// 환경변수: GEMINI_API_KEY

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const MODEL = 'gemini-3.5-flash-lite';

const CATEGORIES = ["지갑/카드", "휴대폰/전자기기", "가방/의류", "신발", "유모차/아동용품", "기타 소지품"];
const ZONES = ["정문 · 글로벌페어", "주토피아", "아메리칸 어드벤처", "매직랜드", "유러피언 어드벤처", "기타 구역"];

const LOST_SYSTEM = `에버랜드 분실물 게시판의 글쓰기 도우미입니다. 사용자의 설명(과 사진)에서 물건 정보를 뽑아 JSON 하나로만 답합니다.
필드:
- title: 게시글 제목(30자 이내, 예: "검정 나이키 백팩 분실"). 습득물이면 "[습득] 검정 나이키 백팩"처럼 씁니다.
- body: 물건 특징을 2~3문장으로 정리(색·브랜드·크기·무늬·들어 있던 것). 설명이나 사진에 없는 내용은 쓰지 않습니다.
- itemCategory: 다음 중 하나 ${JSON.stringify(CATEGORIES)}
- item: 물건 이름 한 단어(예: 백팩, 카드지갑, 휴대폰, 인형)
- colors: 색 목록(예: ["검정"])
- brands: 브랜드 목록(모르면 [])
- zone: 다음 중 하나, 모르면 "" ${JSON.stringify(ZONES)}
- place: 잃어버린(주운) 장소를 짧게(예: "사파리월드 근처"). 모르면 ""
- keywords: 찾는 데 도움이 되는 특징 단어 목록(최대 8개)
구역 참고:
- 정문 · 글로벌페어: 정문, 입구, 매표소, 글로벌페어
- 주토피아: 사파리월드, 로스트밸리, 판다월드
- 아메리칸 어드벤처: T익스프레스, 아마존 익스프레스
- 매직랜드: 후룸이, 썬더폴스
- 유러피언 어드벤처: 캐리비안베이 근처
규칙: 사진 속 사람 얼굴·이름·연락처 같은 개인정보는 적지 않습니다. 추측이 필요한 값은 비워 둡니다.
zone과 place는 사용자가 설명 글에 장소를 적었을 때만 채우고, 사진만 보고는 장소를 짐작하지 않습니다(빈 문자열).`;

// 규칙 기반 색상/브랜드/아이템 추출 (간략 버전)
const COLORS_RE = [
  [/검정|검은|까만|블랙/i, '검정'], [/흰|하얀|화이트/i, '흰색'], [/빨간|빨강|레드/i, '빨강'],
  [/파란|파랑|블루/i, '파랑'], [/남색|네이비/i, '남색'], [/노란|노랑|옐로/i, '노랑'],
  [/초록|녹색|그린|카키/i, '초록'], [/회색|그레이/i, '회색'], [/분홍|핑크/i, '분홍'],
  [/보라|퍼플/i, '보라'], [/갈색|브라운/i, '갈색'], [/베이지|아이보리/i, '베이지'],
  [/은색|실버/i, '은색'], [/주황|오렌지/i, '주황'],
];
const BRANDS_RE = [
  [/나이키|nike/i, '나이키'], [/아디다스|adidas/i, '아디다스'], [/뉴발란스|new\s*balance/i, '뉴발란스'],
  [/아이폰|에어팟|애플|apple|iphone|airpods/i, '애플'], [/갤럭시|삼성|galaxy|samsung|버즈/i, '삼성'],
  [/루이비통|louis/i, '루이비통'], [/구찌|gucci/i, '구찌'], [/노스페이스|north\s*face/i, '노스페이스'],
];
const ITEMS_RE = [
  [/카드\s*지갑|명함\s*지갑/, '카드지갑', '지갑/카드'], [/지갑/, '지갑', '지갑/카드'],
  [/신분증|교통\s*카드|카드/, '카드', '지갑/카드'],
  [/에어팟|버즈|이어폰|헤드폰/, '이어폰', '휴대폰/전자기기'],
  [/휴대폰|핸드폰|스마트폰|폰|아이폰|갤럭시/, '휴대폰', '휴대폰/전자기기'],
  [/카메라|태블릿|아이패드|시계/, '전자기기', '휴대폰/전자기기'],
  [/백팩|배낭/, '백팩', '가방/의류'],
  [/크로스백|숄더백|핸드백|토트백|에코백|가방|파우치/, '가방', '가방/의류'],
  [/패딩|점퍼|자켓|코트|후드|가디건|바람막이|외투/, '겉옷', '가방/의류'],
  [/모자|캡|비니/, '모자', '가방/의류'],
  [/신발|운동화|스니커즈|구두|슬리퍼|샌들|부츠/, '신발', '신발'],
  [/유모차|유아차|웨건/, '유모차', '유모차/아동용품'],
  [/인형|애착|장난감/, '인형·장난감', '유모차/아동용품'],
  [/우산|양산/, '우산', '기타 소지품'],
  [/열쇠|키링|차키/, '열쇠', '기타 소지품'],
  [/안경|선글라스/, '안경', '기타 소지품'],
  [/텀블러|물병|보온병/, '텀블러', '기타 소지품'],
];
const ZONES_RE = [
  [/정문|입구|매표소|글로벌\s*페어/, '정문 · 글로벌페어'],
  [/주토피아|사파리|로스트\s*밸리|판다/, '주토피아'],
  [/아메리칸|아마존|티익스프레스|T익스|익스프레스/, '아메리칸 어드벤처'],
  [/매직랜드|후룸이|썬더/, '매직랜드'],
  [/유러피안|유럽|캐리비안/, '유러피언 어드벤처'],
];

function ruleExtract(text) {
  const colors = COLORS_RE.filter(([re]) => re.test(text)).map(([, name]) => name);
  const brands = BRANDS_RE.filter(([re]) => re.test(text)).map(([, name]) => name);
  let item = '', itemCategory = '';
  for (const [re, name, cat] of ITEMS_RE) {
    if (re.test(text)) { item = name; itemCategory = cat; break; }
  }
  let zone = '';
  for (const [re, name] of ZONES_RE) {
    if (re.test(text)) { zone = name; break; }
  }
  return { colors, brands, item, itemCategory, zone };
}

async function callGemini(key, system, parts) {
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { maxOutputTokens: 600, temperature: 0.2, responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(25_000),
    }
  );
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  return (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
}

export async function onRequest(context) {
  const req = context.request;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return jsonRes(405, { error: 'POST만 허용합니다.' });

  let payload;
  try { payload = await req.json(); } catch { return jsonRes(400, { error: '사진은 1MB 이하로 올려 주세요.' }); }

  const text = String(payload.text || '').trim().slice(0, 300);
  const found = payload.lostType === '습득물';
  const image = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(payload.image || ''));

  if (!text && !image) return jsonRes(400, { error: '설명을 적거나 사진을 올려 주세요.' });

  const rule = ruleExtract(text);

  const GEMINI_KEY = context.env.GEMINI_API_KEY || '';
  const fallback = (note) => jsonRes(200, {
    source: 'rule', note,
    tags: { ...rule, place: '', keywords: [], source: 'rule' },
    title: '', body: '',
  });

  if (!GEMINI_KEY) return fallback(image ? 'AI 키가 없어 사진은 분석하지 못했어요. 설명 글로만 채웠어요.' : '');

  try {
    const parts = [];
    if (image) parts.push({ inline_data: { mime_type: image[1], data: image[2] } });
    parts.push({ text: `${found ? '캐스트가 주운 물건(습득물)' : '방문객이 잃어버린 물건(분실물)'} 설명: ${text || '(사진만 있음)'}` });

    const raw = await callGemini(GEMINI_KEY, LOST_SYSTEM, parts);
    const ai = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim());

    if (!rule.zone && !rule.place && !/근처|앞|옆|입구|출구|에서|쪽/.test(text)) {
      ai.zone = '';
      ai.place = '';
    }

    const tags = {
      itemCategory: CATEGORIES.includes(ai.itemCategory) ? ai.itemCategory : rule.itemCategory || '',
      item: String(ai.item || rule.item || '').slice(0, 30),
      colors: [...new Set([...(ai.colors || []), ...rule.colors])],
      brands: [...new Set([...(ai.brands || []), ...rule.brands])],
      zone: ZONES.includes(ai.zone) ? ai.zone : rule.zone || '',
      place: String(ai.place || '').slice(0, 60),
      keywords: (Array.isArray(ai.keywords) ? ai.keywords : []).slice(0, 8).map(k => String(k).slice(0, 20)),
      source: 'ai',
    };

    return jsonRes(200, {
      source: 'ai',
      tags,
      title: String(ai.title || '').slice(0, 80),
      body: String(ai.body || '').slice(0, 600),
    });
  } catch (err) {
    console.error('분실물 AI 실패', err.message);
    return fallback('AI 응답을 받지 못해 규칙으로만 채웠어요.');
  }
}

function jsonRes(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
}
