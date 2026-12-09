# AGC 30분 운영 점검

> 30분 점검 루틴이 매 회차 이 문서대로 한다. 규칙을 바꾸려면 루틴 지시문이 아니라 이 문서를 고친다.

- 루틴 지시문은 "이 플레이북과 아래 연결 문서를 읽고 그대로 실행"만 한다. 할 일·규칙·순서는 전부 여기.
- 연결 문서(해당 단계에서 반드시 읽고 따른다): `import-declaration.md`(수입신고), `jiyun-rules.md`(집운 배송 요청·취소·재발송).
- 이 문서와 루틴 메모(MEMORY.md)가 다르면 **이 문서가 우선**.
- **상태는 DB 에, 메모에는 안 적는다 (사용자 원칙 2026-11-19).** 무엇을 할지는 `GET /ops/tasks` 가, 무엇을 이미 알렸는지는 `/ops/alerts` 가 안다(0-1절). 루틴 메모에 '다음:' · 'jy/tp/decl/문서 max' · '보고함·재보고 금지' · 물류 문구 목록을 적지 않는다. 물류 문구는 구매 `cn_last_text` · 소포 `last_text` 에, 안내 시각은 묶음 `notified_at` 에, 환불은 구매 `refund_*` 에, 기한 단계는 주문 `deadline_stage` 에.
- 루틴 메모에는 '최신 회차' 한 단락(무엇을 처리했는지 · 막힌 것 · 새로 배운 요령)만 덮어쓴다. 사용자가 내린 건별 결정(📌)은 메모 대신 그 구매·묶음의 memo 칸이나 알림 body 에 남긴다.
- 새 일이 없으면 보고 없이 끝낸다. 처리한 일 · 사용자가 할 일 · 막힌 일이 있을 때만 한국어로 짧게 보고. **보고할 것은 전부 먼저 `POST /ops/alerts` 로 올리고 new=true 인 것만 보고한다.**
- 개인정보: 고객 이름·전화·주소·통관부호·카드값은 절대 출력·보고하지 않는다. 이름은 "박*"처럼 가린다. 고객 정보 임시파일은 쓰고 바로 지운다(컨테이너 /tmp 포함).

## 0. 환경

- AGC FE https://agc-fe.vercel.app — 브라우저 로그인 쿠키로 `fetch('/api/...')`. 서버는 이 PC Docker(agc_app, agc_db, fin_db).
- 마켓 API: `docker exec -i -w /app -e PYTHONPATH=/app agc_app python -` 에서 `from services.order.market_clients import _naver_auth, NAVER_BASE, _coupang_call`. `_naver_auth()` 는 토큰 문자열 → 헤더 `{"Authorization": f"Bearer {t}", "Content-Type": "application/json"}`. `_coupang_call(method, path, query="", body=None)` — body 는 4번째 인자. 쿠팡 vendorId A01774978.
- HQ 키: `C:\Users\iwill\.hq\agent_key` (헤더 X-Service-Key) → http://127.0.0.1:8400/svc. 비밀번호·카드값은 HQ 에서 읽고 출력하지 않는다.
- 영수증 폴더: `C:\Users\iwill\AGC\receipts\` (세션 폴더 아님 — 옛 세션 폴더는 11-12 세션 삭제로 사라짐. git 에는 안 올라감) — 파일명 `{YYYYMMDD}_{주문코드}_{구매|집운}_주문상세_{타오바오번호}.pdf`.
- AGC `/api/orders` 의 receiver 는 가린 값 → 고객 원본은 마켓 API(네이버 product-orders/query 의 shippingAddress·individualCustomUniqueCode, 쿠팡 ordersheets 의 receiver·overseaShippingInfoDto)로.

## 0-1. 할 일 · 알림 API (2026-11-19, 매 회차 맨 앞)

- 로컬 서버 `http://127.0.0.1:8000`, 헤더 `X-API-Key` = `C:\Users\iwill\.agc\api_key` (값 출력 금지). `/ops/*` 는 API 키로 된다. 그 밖의 주문 API(`/orders` 등)는 지금처럼 agc-fe 탭 로그인 쿠키로 `fetch('/api/...')`. (키 파일을 못 읽으면 `/ops/*` 도 agc-fe 탭에서 `/api/ops/...`.)
- **회차 모드 (비용 줄이기, 2026-11-19)**: 루틴 지시문 0단계에서 `GET /ops/check-mode` 가 full 일 때만 이 문서를 읽는다. full 조건(서버 계산): 급한 할 일(클레임·발주확인·네이버 발송지연·수입신고·취소 후속·구매·집운 결제 안내·송장, 안 알린 기한·재고) · 안 전한 알림 · 최근 55분 새 주문·클레임 중 하나라도 있으면 / 집운 결제 대기·출고 대기·수입신고 접수 전이 있으면 두 회차에 한 번(90분마다) / **강제 정식 점검은 하루 한 번 04:30 회차(사용자 11-19, 루틴 45분 격자) — 이 회차에는 10-1절 '주문 놓침 점검'도 한다(따로 돌던 04:00 루틴은 사용자 지시로 없앰고 여기로 합침, 11-19)**. 그 밖은 idle·skip(아무것도 안 하고 끝).
  - **idle 회차도 중국 물류는 본다 (사용자 11-19)**: 루틴 지시문 0-A — tasks 의 cn_track(구매) 항목만 물류 화면에서 읽고, 판매처 발송·창고 입고·이상이 새로 보이면 그 회차를 정식 점검으로 올린다(쓰기는 정식 점검에서). skip(밤) 회차는 안 본다.
  - 위험: 그 밖의 서버가 모르는 변화(유니패스 오류통보·旺旺 답)는 일이 없는 날엔 최대 하루 늦게 잡힐 수 있다. 그래서 정식 점검 회차에는 이 문서의 브라우저 확인(3·5·6·8·9절)을 빠짐없이 한다.
- **서버 조회 실패 시(서버 꺼짐 · 500 · 연결 안 됨, 11-19 14:47 실제 있었음)**: 그 회차는 예전 방식으로 확인한다 — agc-fe 탭에서 `GET /api/orders?stage=received&include_test=true` · `?stage=processing` · `?stage=cancelled`, `GET /api/taobao-purchases`(cn_status ordered·shipped), `GET /api/jiyun-bundles?status=active`, `GET /api/jiyun-shipments`, `GET /api/import-declarations/pending` 을 직접 보고 아래 4~10절대로 처리. agc-fe 도 안 되면(`docker ps` 로 agc_app·agc_db 상태 확인) 마켓 API(0절)로 새 주문·클레임만 확인하고 "AGC 서버 다운 — {상태}"를 보고(알림 기록은 서버가 살아나면 다음 회차에). 알림 POST 가 실패하면 보고는 그대로 하되 다음 회차에 같은 내용이 다시 보고될 수 있음을 감수한다.
- **시작: `GET /ops/tasks`** → items 를 priority 순서로 처리한다. type 별로 이 문서의 해당 절을 따른다:
  | type | 절 | 끝낸 뒤 서버에 남길 것 |
  |---|---|---|
  | claim | 9 | 처리 결과 알림(kind claim) |
  | confirm · naver_delay · purchase | 4 | 발주확인 API · `POST /ops/orders/{id}/mark {delay_requested_at}` · 구매 기록(stock_ids 있으면 재고 사용) |
  | import_decl · import_status | 8 | 신고 기록 POST/PATCH |
  | cancel_followup · refund_wait | 9 | 구매 `refund_status/refund_no` PATCH 또는 집운 재고 |
  | cn_track | 5 | 구매 PATCH(cn_status · cn_last_text) · 소포 API |
  | jiyun_pay_notice · jiyun_pay_wait | 6 | 안내 후 `POST /ops/bundles/{code}/notified` |
  | dispatch_check · invoice | 7 | 집운 PATCH · 마켓 발송처리 |
  | deadline | 10 | 알림 후 `POST /ops/orders/{id}/mark {deadline_stage}` |
  | stock_aging | 9 | 알림(kind stock_aging) |
- tasks 에 안 나오는 확인은 그대로 한다(타오바오 계정 확인 3절, 사용자가 결제한 집운 찾기 6절, 쿠팡 RU·CC · 환불 목록 9절, 유니패스 처리현황 8절, 알리페이 잔액 2절).
- **알림(재보고 막기)**: 보고할 일마다 `POST /ops/alerts {key, kind, title, body?, level?, order_codes, target, source:"routine:qDZcwsTKTD0rQZrq"}` (reported 는 보내지 않음) → **new=true 인 것만 이번 보고에 넣는다**, new=false 면 이미 알린 것(보고 안 함). **최종 보고를 쓰기 직전에** 이번 보고에 넣은 알림 id 전부 `PATCH /ops/alerts/{id} {reported:true}` → 그다음 바로 최종 답. (먼저 reported 로 찍고 회차가 끊기면 사용자에게 안 간 채 "전함"으로 남는다 — 11-19 Manager2 지적. 반대로 PATCH 전에 끊기면 다음 회차 unreported 로 다시 잡혀 한 번 더 보고될 뿐.) key = `{kind}:{대상}[:{단계·숫자}]`:
  - 새 주문 `order_new:OR-…` · 구매 막힘 `purchase_blocked:OR-…:{사유코드}` · 로그인 `login_needed:{taobao|unipass|agc}:{YYYYMMDD}` · 잔액 `alipay_low:{날짜}`
  - 집운 결제 안내 `jiyun_pay_needed:PRE_LP…` · 묶음 일부 입고 `bundle_partial:PRE_LP…:{n}/{m}` · 소포 일부 `package_partial:purchase:{id}:{n}/{m}`
  - 집운 결제 기록 `jiyun_paid:LP…` · 출고 `dispatched:{jiyun_no}` · 송장 `invoice_sent:OR-…` · 신고 `import_sent:{신청번호}` · 오류 `import_error:{신청번호}`
  - 클레임 `claim:OR-…:{상태}` · 환불 `refund:purchase:{id}:{requested|success|rejected}` · 기한 `deadline_{d3|d1|over}:OR-…` · 재고 `stock_aging:{stock_id}`
- **안 전한 알림도 전한다**: 매 회차 `GET /ops/alerts?unreported=true` (서버 자동 처리 결과 card_confirmed · 쿠팡 클레임 claim, 지난 회차에 끊겨 못 전한 것) → 이번 보고에 한 줄씩 넣고, 위와 같이 최종 보고 직전에 `PATCH {reported:true}`.
- 상황이 끝났으면(예: 결제 안내한 묶음이 결제됨) `PATCH /ops/alerts/{id} {resolved:true}` — 같은 key 가 나중에 다시 생기면 새 알림으로 열린다.
- 같은 상태 반복 보고 금지는 key 가 막아 준다(숫자가 바뀌면 key 도 바뀌어 새로 알림).
- 사람용 확인 화면: 판매 › 오늘 할 일 https://eido-agc.vercel.app/ops (왼쪽 할 일 = /ops/tasks, 오른쪽 AI 알림 = /ops/alerts). 사용자가 '끝남'으로 바꾼 알림은 resolved.

## 0-2. 집운 동기화 (집운 결제 후 구간, 2026-11-19)

> 집운 결제 **후**(拣货·출고·새 물류번호)는 타오바오 집운 JSON 으로 서버가 판단한다. 집운 결제 **전**(판매처 발송·창고 입고)은 JSON 이 없어서 5절대로 물류 화면을 본다.
> 서버는 타오바오에 로그인할 수 없으니, 결제용(ediopur01 · QVKDNMN3) 로그인 탭이 받아서 넘긴다. AI 는 JSON 을 해석하지 않고 전달만 한다.

REPL 에서 그대로 (탭은 결제용 로그인일 때만 — 아니면 건너뜀):
> **2026-12-08 화면 변경**: `pcs.i56.taobao.com/user/consolidation/conso_order_list` 가 새 화면 `https://i.taobao.com/my_itaobao/consolidation` 으로 자동 이동하고 옛 JSON(`consolidationOrderList.json`·`orderDetail.json`)은 빈 응답이다. 새 화면은 **페이지 안 `window.lib.mtop`** 으로 `mtop.alibaba.ovs.base.logstics.conso.list.query`(목록)·`...conso.order.detail.get`(상세)를 부른다. 아래 코드는 그 응답을 옛 서버 입력 모양(orderNum·statusDesc·details·traces)으로 바꿔 `/ops/jiyun-sync` 에 보낸다(서버 변경 없음). 12-08 실측: 동기화 정상, 출고 감지 정상. **트레이스 페이지(`detail.i56…/trace_detail.htm`)는 슬라이더로 막힐 수 있다 → 슬라이더가 보이면 시도하지 말고 `traces:{tid:""}`(출고 시각=지금)로 넘긴다.** 옛 목록에 없던 11-19 이전의 파손 소포 거래(3317194272023028883, LP00855495416586)는 `orders` 에서 제외한다(서버가 사용자 결제 집운으로 오인).
```js
const AK = (await fs.readFile('C:/Users/iwill/.agc/api_key','utf8')).trim();
const SYNC = async (b) => (await fetch('http://127.0.0.1:8000/ops/jiyun-sync',{method:'POST',headers:{'X-API-Key':AK,'Content-Type':'application/json'},body:JSON.stringify(b)})).json();
const jtab = await openTab('https://i.taobao.com/my_itaobao/consolidation?firstTab=WAIT_RECEIVE'); await sleep(4500);   // 로그인 계정 ediopur01 이어야 함(맨 위 닉네임)
const cardsAll = await jtab.evaluate(async () => {
  const q = async (d) => (await window.lib.mtop.request({api:'mtop.alibaba.ovs.base.logstics.conso.list.query', v:'1.0', type:'GET', dataType:'json', data:Object.assign({siteCode:'KR',clientType:'TAOBAO_PC',channel:1,pageNo:1,pageSize:50}, d)})).data;
  const out = [];
  for (const d of [{firstQueryScene:'WAIT_RECEIVE',secondQueryScene:'IN_TRANSIT'},{firstQueryScene:'WAIT_COMBINE',secondQueryScene:'WAIT_PAY'}]) {   // 결제 후 운송 중 · 결제 전 대기
    for (let p=1;p<=4;p++){ const r = await q(Object.assign({},d,{pageNo:p})); (r.secondPackageCardVOList||r.firstPackageCardVOList||[]).forEach(c=>out.push(c)); if(!r.hasMore) break; } }
  return out.map(c=>({t:c.tradeCardVO.tradeOrderId, lp:c.lpOrderId, mail:c.mailNo, d:(c.latestTrackingNode||{}).trackingNodeDesc, dd:(c.latestTrackingNode||{}).trackingNodeDetailDesc, items:(c.tradeCardVO.itemVOList||[]).map(i=>i.subTradeOrderId)}));
});
const byT = {}; for (const c of cardsAll) { const b = byT[c.t] ||= {t:c.t, lp:c.lp, mails:[], d:c.d, dd:c.dd, items:new Set()}; if (c.mail) b.mails.push(c.mail); c.items.forEach(i=>b.items.add(i)); if (!/仓库处理中|等待仓库|仓库已开始拣货/.test(c.d||'')) { b.d=c.d; b.dd=c.dd; } }
const SKIP = new Set(['3317194272023028883']);   // 11-19 파손 소포 옛 거래
const orders = Object.values(byT).filter(b=>!SKIP.has(b.t)).map(b=>{ const out = !/仓库处理中|等待仓库|仓库已开始拣货|待/.test(b.d||''); return {orderNum:b.t, statusDesc: out?'已出库':b.d, statusDetail: out?`${b.d||''} ${b.dd||''}`.slice(0,190):(b.dd||''), statusCode:'', packageCount:b.mails.length||null}; });   // 출고 이후 상태(出口清关完成·已抵港·本地物流揽收…)는 모두 '已出库'로 본다
const mkDetails = async (ids) => { const o = {}; for (const id of ids) { const b = byT[id]; const dj = await jtab.evaluate(async (tid)=>{ try{ return (await window.lib.mtop.request({api:'mtop.alibaba.ovs.base.logstics.conso.order.detail.get', v:'1.0', type:'GET', dataType:'json', data:{siteCode:'KR',clientType:'TAOBAO_PC',channel:1,lang:'zh_CN',tradeId:tid}})).data; }catch(e){ return null } }, id); if(!dj) continue; const m = (dj.packageTab||[])[0]?.modules||{}; const mails = [...new Set([...(b.mails||[]), ...((b.dd||'').match(/物流单号为(\w+)/)||[]).slice(1)])]; o[id] = {lpNo:b.lp, mailNos:mails, firstStageOrders:[...b.items].map(x=>({orderNum:x})), statusDesc:b.d, statusDetail:b.dd, receiver:{name:(m.addressInfo?.contactInfo||'').replace(/\s+\+?\d[\d\-*()]*\s*$/,'').trim(), addr:m.addressInfo?.address||''}}; } return o; };
let r = await SYNC({orders});
if (r.need_detail?.length) { const details = await mkDetails(r.need_detail); r = await SYNC({orders, details}); }
if (r.need_trace?.length) { const traces = {}; for (const id of r.need_trace) traces[id] = ''; r = await SYNC({orders, details: {}, traces}); }   // 트레이스 슬라이더 때문에 출고 시각은 지금으로
console.log(JSON.stringify({dispatched: r.dispatched, new_paid: r.new_paid, mismatch: r.mismatch, errors: r.errors}));
await closeTab(jtab);
```
- 응답(받는 사람 원본 없음): `dispatched`(서버가 집운 기록을 출고·H B/L·출고 시각으로 바꿈 → 할 일 invoice · import_decl 이 생김, 알림 dispatched), `new_paid`(사용자가 결제한 집운인데 우리 기록 없음 → 할 일 jiyun_record, 알림 jiyun_paid), `mismatch`(받는 곳이 그 주문 고객과 다름 → 알림 level blocked, **拣货 전이면 退款/投诉 가능하니 바로 보고**), `need_detail`/`need_trace`(위 코드가 처리), `errors`.
- jiyun_record 처리: 6절 '사용자가 결제한 집운 기록'대로 PDF·`POST /api/jiyun-shipments(/bundle)`·실측. 기록하면 할 일에서 빠진다.
- 상태는 서버 테이블 jiyun_trade 에 남는다(메모에 집운 상태 목록을 적지 않는다).
## 1. 테스트 주문

- 목록 API(/api/orders, /api/taobao-purchases, /api/jiyun-shipments, /api/domestic-shipments)는 테스트 주문(is_test — 박찬호 본인 시험 주문 OR-261025-0001·0002, OR-261027-0002)을 기본으로 뺀다. 점검은 기본값(테스트 제외)으로 부른다.
- 테스트 주문과 그 상자(993101629730, 집운 8·10·11)는 추적·송장 처리·보고를 하지 않는다(사용자 11-06). **단 발송기한 관리(9단계)는 테스트 주문도 똑같이.**
- 새 테스트 주문(받는 사람 박찬호 본인)이 들어오면 결제하지 말고 `update market_order set is_test=true where code='OR-…'` 후 한 번 보고.

## 2. 결제 수단 · 원화 기록

- 타오바오 상품은 **알리페이 잔액(账户余额)** 으로 결제(사용자가 1위안≈202원에 충전). 잔액이 결제액보다 적을 때만 연동 현대카드로 결제하고 "알리페이 잔액 부족 — 충전 필요(잔액 ¥…)" 보고. 잔액이 ¥300 아래로 내려가면 한 번 "잔액 ¥… 남음" 보고.
- 결제는 한 회차에 필요한 만큼 한 번에(1건씩 나누지 않음). 알리페이 '앱 QR 스캔 인증'이 뜨면 그 회차 멈추고 QR 캡처 1회 보고, 사용자가 '결제해'라고 할 때까지 그 주문 결제 재시도 금지.
- **집운 운임은 에이전트 폰으로 에이전트가 낸다 (사용자 11-21 "다음 결제해야하는 거 있으면 핸드폰으로 해봐")**. 폰 = 갤럭시 A17(ADB `C:\Users\iwill\AGC\tools\platform-tools\adb.exe`, 시리얼 RFKYC0JR37T, 화면잠금 없음, 타오바오 앱 결제용 계정 로그인 — HQ company-info 20 \"PC 연결\"). **폰은 한 번에 한 세션만 (11-22 사고: 루틴과 부모가 동시에 폰을 만져 탭이 엉뚱하게 눌리고 다른 고객 소포가 섞인 결제 화면이 두 번 뜸)**: 폰을 쓰기 전에 `C:\Users\iwill\AGC\tools\phone.lock` 을 본다 — 파일이 있고 수정 시각이 20분 안이면 폰을 쓰지 말고 그 단계는 다음 회차로 미룬다(보고 없이). 폰을 쓸 땐 시작할 때 이 파일에 `{세션} {시각}` 을 쓰고 끝나면 지운다. **결제 비밀번호를 넣기 직전 화면(集运订单确认)을 스크린샷으로 다시 보고 소포 수 1묶음·받는 사람이 그 고객인지 확인한 뒤에만 立即支付**. 와이파이 ADB 는 쓰지 않는다(USB 와 함께 켜면 명령이 두 장치로 갈라져 꼬임). **첫 결제 시험 끝 (11-21 18:1x 부모, PRE_LP000000001D ¥97 · 001B ¥51.50) → 이제 루틴이 jiyun_pay_notice 가 나오면 그 회차에 바로 폰으로 결제한다** (알림 jiyun_pay_needed 대신 결제 후 jiyun_paid 보고). 폰 집운 결제 순서: ① 앱 열기 `monkey -p com.taobao.taobao -c android.intent.category.LAUNCHER 1` → 我的淘宝(972,2219) → 跨境工具 \"待集运\"(144,1178) ② 已入仓待集运 목록에서 **이 묶음 소포(运单号 = AGC 구매 cn_tracking_no)만 체크**, 나머지는 왼쪽 동그라미(약 71,{그 줄 y})로 해제 — 맨 아래 \"去集运付款(n)\" 의 n·합계 무게 30kg 이하 확인 ③ 去集运付款(863,2219) → 集运订单确认 화면 스크린샷으로 **받는 곳 시·구 + 이름 첫·끝 글자가 그 주문 고객과 같은지** 확인(다르면 주소 줄 눌러 바꾸기, 결제 금지) · 支付方式 支付宝(大陆) 체크 확인 ④ 立即支付(540,2223) → 알리페이 창은 화면 캡처가 검게 나옴(보안) → `uiautomator dump` 로 \"支付金额…元\"·\"已选中,账户余额\" 확인 → 결제 비밀번호(HQ company-info 17 details \"결제 비밀번호\", 출력 금지)를 숫자 키패드 탭: 1(181,1729) 2(541,1729) 3(901,1729) 4(181,1892) 5(541,1892) 6(901,1892) 7(181,2055) 8(541,2055) 9(901,2055) 0(541,2218) ⑤ dump 에 \"支付成功\" 확인 → BACK. 고객이 여럿이면 고객마다 ②~⑤ 반복 ⑥ 바로 0-2절 집운 동기화 → new_paid · receiver_check match 확인 → 6절대로 기록. 앱 我的淘宝 첫 화면 닉네임이 eido_pur 로 보여도 설정→切换账号 에서 \"ediopur01 当前登录\"이면 결제용이다(11-21 확인). **PC 타오바오 결제용 로그인이 풀리면(슬라이더·그림 캡차로 막힐 때) 폰으로 QR 로그인 (11-21 성공)**: PC 로그인 화면을 새로 띄워 바로 screenshot → QR 부분(대략 x358~580, y307~529)을 잘라 흰 여백 넣어 `adb push … /sdcard/DCIM/qr_{시각}.png` + `am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/DCIM/…` → 폰 타오바오 앱 첫 화면 왼쪽 위 스캔(113,290) → 아래 相册 첫 사진 탭 → 확인 로그인. QR 은 2~3분이면 만료되니 한 번에. **확인 로그인 뒤에는 그 로그인 탭을 다른 주소로 옮기지 말고, 탭이 스스로 i.taobao.com 으로 넘어갈 때까지(최대 15초) 기다린 뒤 그 탭에서 계정을 읽는다** — 넘어가기 전에 goto 하면 로그인이 안 걸린 채 로그인 화면으로 돌아온다(11-23 세 번 실패 원인). 같은 시간에 다른 세션이 타오바오 로그인·로그아웃을 하면 서로 끊으니 리서처와 겹치지 않게. 끝나면 폰의 qr 사진 지우기. 사진 권한은 `pm grant com.taobao.taobao android.permission.READ_MEDIA_IMAGES` 로 줘 둠. **폰 타오바오 앱 로그인이 풀리면 비밀번호 대신 \"支付宝登录\"(알리페이로 로그인)을 누른다 — 폰의 즈푸바오 앱이 결제용 계정으로 로그인돼 있어 그걸로 바로 들어간다(사용자 11-21).** 폰 타오바오 앱 我的淘宝→官方集运→待集运 탭에는 PC 에서 안 보이는 **입고 소포 목록(运单号·무게·cm)** 이 나온다 — 입고 확인에 써도 된다(uiautomator dump 로 글자 읽기). 결제수단 말이 없으면 잔액으로 기록.
- **원화는 서버가 선입선출로 다시 계산한다 (2026-11-20, 설정 › 알리페이 잔액 /alipay-balance)**: 사용자가 충전할 때마다 위안·낸 원화를 기록하면, 잔액 결제(pay_method alipay + charged_source 에 "잔액")는 오래된 충전부터 깎아 그 환율로 원화를 계산해 charged_krw·charged_source("알리페이 잔액 선입선출 ¥40×202.00 + ¥23×201.00")·FIN 지출을 서버가 고친다. 루틴은 지금처럼 아래 값으로 기록만 하면 된다(곧 서버 값으로 바뀜). 장부 잔액은 `GET /alipay-balance` 의 balance_cny — 실제 알리페이 잔액과 크게 다르면 충전 기록 누락일 수 있으니 1회 보고.
- 원화(기록할 때 임시값): 알리페이 잔액 결제(상품·집운) = 위안×202 반올림, charged_status "settled", charged_source "알리페이 잔액 결제(1위안 202원 충전분)", pay_method "alipay". FIN 지출 method 가 '알리페이(현대카드)'로 들어오면 `PATCH /svc/expenses/by-key/{ext_key} {method:"알리페이 잔액"}`. 微信支付(위챗페이) 집운만 위안×201.02, pay_method "other", settled.
- 카드 결제(VISA 8904): 직후 추정(위안×204.4, "none", "추정: 알리페이 연동 현대카드, 카드 승인내역 대조 전")로 기록만 한다. **카드 승인 대조는 서버가 10분마다 자동으로 한다(2026-11-19, FIN 카드 승인 ±15분·±5% → approved, 알림 card_confirmed)** → 루틴은 0-1절대로 unreported 알림의 "카드값 확정"만 보고한다. FIN 카드 내역을 직접 대조하지 않는다. (아래는 서버가 하는 일 — 참고용) FIN 카드 내역(`select used_date, used_time, merchant, amount from card_transaction where merchant ilike '%taobao%' and not canceled order by used_date desc, used_time desc limit 20;` on fin_db)에서 결제 시각 ±15분·금액 ±5% 승인을 찾아 PATCH {charged_krw, charged_status:"approved", charged_source:"현대카드 승인 {금액}원 ({merchant} {날짜 시각}, FIN 카드 대조)"} 후 "카드값 확정" 보고. 이미 approved/settled 면 건드리지 않음. 아직 없으면 다음 회차(보고 안 함).

## 3. 타오바오 계정

- 결제용 ediopur01(집운 ID QVKDNMN3), 리서치용 eido_pur(집운 ID YIEVGIN3). 로그인 계정은 https://pcs.i56.taobao.com/user/consolidation/conso_order_list 왼쪽 위로 확인.
- **리서치용으로 로그인돼 있으면 절대 로그아웃·전환하지 않는다**(리서치 우선, 11-04). 결제용 단계(구매, 결제용 집운·구매목록 확인)는 건너뛰고, 새 주문이 있으면 발주확인·발송지연까지만 하고 "리서치 계정 로그인 중 — 결제 대기 주문: {코드}" 1회 보고(대기 코드가 바뀔 때만 다시).
- **리서치 시간대 (사용자 11-22): 매일 KST 14:00~19:00, 보조 06:00~09:00.** 이 시간엔 리서처가 PC 타오바오를 리서치 계정(eido_pur)으로 쓸 수 있다 → 루틴은 계정을 바꾸지 않는다. **결제용(ediopur01)으로 로그인돼 있으면 시간대와 상관없이 결제 단계를 그대로 한다**; 리서치 계정·로그아웃일 때만 결제용 단계를 건너뛴다(새 주문은 발주확인·발송지연까지, 결제 대기 코드 1회 보고). 루틴을 멈출 필요는 없다.
- **(11-23 보류) eido_pur 세션이 몇 분 만에 끊기는 원인 확인 중** — QR 로그인(11-22 14:12, 11-23 10:2x·11:2x)과 비밀번호 로그인(11-23 11:4x) 모두 몇 분 뒤 끊김. 11-23 10:27 캡차 뒤 계정 위험 제어로 보임. 원인 확인 전까지 eido_pur 로그인 시도를 줄이고, 끊기면 바로 결제용으로 복구. 결제용(ediopur01) QR 로그인은 문제없음. 아래 줄은 참고로만: - **리서치 계정 로그인도 폰 QR 로 (11-22 성공)**: 리서처가 시작을 알리면 부모 세션이 폰 타오바오 앱 我的淘宝 → 설정(1004,210) → 切换账号(275,2180) → eido_pur 줄 \"切换\"(903,861)로 바꾼 뒤, PC 로그아웃 → 로그인 QR 을 같은 방법으로 찍는다 → PC 가 eido_pur 인지 확인 → **폰은 같은 화면에서 ediopur01 \"切换\"으로 바로 되돌린다**(폰 앱은 늘 결제용). 슬라이더 없이 된다.
- **리서치 시간대 밖인데 리서치 계정이거나 로그아웃이면, 루틴이 직접 폰 QR 로 결제용(ediopur01)에 다시 로그인한다** (2절 'PC 타오바오 결제용 로그인이 풀리면' 절차. 슬라이더·그림 캡차는 풀지 않음). 단 `message_agent list` 에 리서처(FKPpW5wkQEGG6Uq2)가 working 이면 바꾸지 말고 한 줄 보고만.
- (아래 11-09 규칙은 폰 QR 로그인이 생기기 전 것 — 위 두 줄이 우선) 로그아웃 상태면 **자동 로그인·슬라이더 시도 금지**(11-09). 아이디 입력만 해 두고 "결제용 로그인 필요 — 아이디 입력해 둘 테니 슬라이더만 밀어 주세요" 1회 보고. 로그인 화면 탭은 닫지 않는다.
- 결제용으로 로그인돼 있으면 아래 단계 모두 진행.

## 4. 새 주문

`GET /api/orders?stage=received&include_test=true`. 클레임(claim_type)이 있으면 처리하지 말고 보고. 실제 고객 주문마다:

1. 발주확인: `POST /api/orders/{id}/confirm`.
2. 네이버면 발송지연 1회(tasks 의 naver_delay — 성공하면 `POST /ops/orders/{id}/mark {delay_requested_at}`, 마켓 원본에 이미 보이면 서버가 알아서 채움): `POST {NAVER_BASE}/v1/pay-order/seller/product-orders/{line_no}/delay` body `{dispatchDueDate: 주문일+14일 "YYYY-MM-DDT23:59:59.000+09:00", delayedDispatchReason:"OVERSEA_DELIVERY", dispatchDelayedDetailedReason:"해외 구매대행 상품으로 중국 현지 구매 후 국제 배송(해운) 진행 중입니다. M월 D일까지 발송 예정입니다."}` → 조회로 반영 확인.
3. 쿠팡 받는 사람·통관부호가 빈값이면(11-10~ 쿠팡 API 현상): Wing 배송관리 → 상품준비중 → '엑셀 다운'(사유 5자 이상) 배송리스트에서 수취인이름(AA)·우편번호(AC)·주소(AD)·개인통관번호(AJ)·통관용수취인전화번호(AK, 010 — AB 안심번호 말고). AGC 가 비어 있으면 채우고(`_enc`·`run_pccc_check`, `norm_phone`·`receiver_fingerprint`) 통관 검증 '일치' 확인. 엑셀은 바로 지운다.
4. **(폐기) 창고 주소만 넣어 사는 방식은 쓰지 않는다 (사용자 12-04 "저렇게 해서 보내면 주문 안 떴잖아")**: 11-14 천묘마트 시험(구매 43)이 창고에 도착해 수령까지 됐는데 待集运 목록에 안 떴다(11-15 사용자 확인). 받는 곳을 집운 창고 주소 카드(수취인=고객 이름)로만 넣어 산 주문은 집운 계정에 등록되지 않을 수 있으니, 12-03 푸주(山隅食集 첫 주문 3317046493049038065, 환불)와 12-03 차지 OcuWell(3316602003079110085, 12-04 환불 신청)처럼 만들지 않는다. **구매는 반드시 결제 화면에서 고객 한국 주소 카드를 골라 集运-海运(주문 상세에 고객 한국 주소 + [转运仓] 창고가 같이 보이는 형태)으로 한다.** 한국 주소로 集运-海运이 안 되는 판매처는 쓰지 않는다. (옛 천묘·루이싱 과일C 예외 문구는 삭제함.)
5. **사기 전에 집운 재고 먼저 (2026-11-18):** `GET /api/jiyun-stock/match?order_id={id}` — 같은 SKU(상품코드·옵션·묶음 수)의 보관 중(available) 재고가 있으면 **타오바오에서 사지 말고** 가장 오래된 것부터 `POST /api/jiyun-stock/{stock_id}/use {order_id}` → 그 소포의 타오바오 구매가 이 주문로 옮겨 감(원가도). 소포가 이미 창고 입고면 곧바로 6장 집운 결제 안내(새 고객 주소 置顶), 이동 중이면 입고 대기. "재고에서 씀"으로 1회 보고. 재고 목록: `GET /api/jiyun-stock?status=available` (화면: 판매 › 집운 재고).
6. 타오바오 구매(결제용 로그인일 때만): seller_code `PR-...-{옵션id}[xN]` → product_option(옵션명·현재 원가, id 고정 — 2026-11-18)·price_survey.taobao_url (그 제품 최근 조사). 상세에서 옵션 → 领券购买 → 주문서 使用新地址 → 切换(첫 클릭이 자주 안 먹음 — GHIJ 가 안 보이면 한 번 더) → GHIJ → 韩国 → 确定 → 시/구(iframe member1.tmall.com, 광주는 '전남광주통합특별시') → 상세주소·우편번호·이름·**통관부호(P+12)**·전화(+82, 숫자만) 입력·저장 → 그 주소 카드 선택 확인. 이미 저장된 고객이면 그 카드(`getByText(이름,{exact:true})`)를 누르고 자동으로 채워진 个人通关号 앞4·뒤5자리가 주문 통관부호와 같은지 확인.
   - 跨境段物流方式 **集运-海运**(直邮 아님, 합계에 跨境段运费가 없어야 함), 人民币 체크, 데이터 전송 동의 체크박스(ant-checkbox) checked 확인 후 提交订单(버튼 위치는 클릭 직전에 다시 잰다).
   - 알리페이 캐셔: 기본 VISA****8904 → '其他方式付款' → '账户余额' 라디오(잔액 ≥ 결제액) → iframe(pcauth-site.alipay.com/PASSWORD…) `#input_otp` 에 결제 비밀번호 6자리 pressSequentially(HQ `/svc/company-info/17` '결제 비밀번호', 출력 금지) → '确 定' → 支付成功. 잔액 부족일 때만 카드(HQ `/svc/company-info/15` 유효기간·CVC).
   - 같은 상품 연속 구매는 함수(toConfirm→pickCard→prepSubmit→submitAndPay)로 묶으면 빠르다.
   - 조사 판매처에서 못 사면(한도·품절) 결제하지 말고 보고. 예외: 비타 레몬티(PR-261019-0003)는 欢乐开怀食品旗舰店(787539058020) '【原箱15瓶】原味柠檬茶' ¥59.90 근처면 사도 됨(11-03).
  - 오레오 구름 케이크(PR-261115-0003): 조사 판매처(亿滋 공식 1091512708095)가 PC에서 앱 전용(请扫描二维码, 百亿补贴)이면, **바닐라 밀크(옵션 1010)** 는 悠乐食品专营店(970182052610) '【1盒/12枚】香草牛乳味' ¥18 이하면 **1박스 주문만** 사도 됨 (한도 50, 한국 주소 집운-해상 확인, 11-18 리서처 조사). 1박스는 이익 약 1,500원, **3박스·12박스 묶음은 ¥17.5로 사면 손해(3박스 약 -250원, 12박스 약 -6,700원)** → 결제하지 말고 보고. **딸기(옵션 1011)** 는 PC로 살 대체 판매처 없음 → 결제하지 말고 보고.
   - **사은품 소포(赠品, "单拍不发货" 표시 포함)는 같은 고객 주문이면 집운 결제에 반드시 같이 넣어 고객에게 함께 보낸다 (사용자 11-30 "걍 보내", 12-02 "사은품 왜 안보냈노" 질책: 12-02 OR-261130-0003 때 사은품이 이미 창고에 있었는데 빼고 결제함 = 규칙 위반).** 결제 전에 待集运 목록에서 이 고객 주문의 사은품 소포(같은 판매처·같은 주문번호 묶음, 상품명에 赠品)가 입고돼 있는지 꼭 본다 — 입고돼 있으면 본품과 한 묶음으로 체크해 같이 결제한다(무게 30kg 이하 안에서). 사은품이 아직 안 왔을 때만 본품을 먼저 결제하고, 결제 뒤에는 묶음을 못 바꾸니 사은품은 입고되면 창고에 두었다가 같은 고객 다음 주문에 넣고 사용자에게 1회 보고한다. 사은품이 함께 나가면 수입신고 품목에 사은품 한 줄 추가(성분표 이미지 첨부).
- **타오바오 주소록 정리 (사용자 12-03 "최근 주문 고객 주소 남기지 말고 배송완료되면 삭제하는 규칙으로")**: 100개 한도라, 진행 중(stage 가 received·processing — 배송완료·취소 전) 주문이 있는 고객의 한국 주소만 남기고 **배송완료(stage done)·취소된 주문 고객의 주소는 지운다**(최근 21일 보관 규칙은 폐지). 기본 주소(威海 집운 창고, 박찬호 행)와 아직 입고·결제 안 된 소포가 있는 고객은 절대 삭제 금지. 04:30 하루 점검에서 매일 정리하고, 새 주소를 저장하다 95개를 넘으면 그 자리에서도 정리한다. 수취인 이름으로 대조하되 같은 이름의 진행 중 주문이 하나라도 있으면 남긴다. 12-03 20:5x 전체 정리 실행.
- **블랙리스트 (사용자 12-01 "두번째부터 ㄱㄱ", "데이터베이스화·개발자 모드에서 보기")**: 서버 DB(customer_blacklist)와 화면(개발자 모드 › 대시보드 › 블랙리스트)에 올라간 이유 주문(제품·마켓·사유·손실)까지 기록된다. 같은 고객이 **우리가 손해(구매·집운 비용을 못 돌려받음)를 본** 고객 귀책 취소·반품을 두 번째 하면 등록(사용자 12-01 "우리가 손해 입은 경우에만": 손해 없이 환불로 끝난 취소는 세지 않음, 한 시간 안에 낸 건 한 번으로 셈, 판매자 귀책 사유 제외). 루틴은 새 주문마다 GET /blacklist/check?order_code= 로 확인해 blacklisted 면 발주확인만 하고 구매는 보류한 채 사용자에게 1회 보고하고, 04:30 하루 점검에서 POST /blacklist/scan 으로 반복 고객을 찾아 등록 결과를 보고한다. 수동 등록은 POST /blacklist {order_code, reason}. 현재 등록 0명(OR-261125-0003 창원 고객은 첫 반품이라 해제, 확인요청 640464018 결과는 12-08 전후 확인해 보고).
- **쿠팡 소액 반품(5만 원 이하 해외배송)은 쿠팡이 회수 없이 직권 환불**하며 판매자는 막을 수 없다. 이미 국내 출고된 건이면 타오바오 환불·집운 재고 대상이 아니라 '손실로 닫기' + 쿠팡확인요청(윙 문의내역 helpseller, 구매대행 상품 & 자동환불 회수지원 외, 14일 이내)으로 초도 배송비·상품가 보상 요청.
- 안전장치: 실결제가 조사가보다 20% 넘게 비싸거나 ¥400 초과, 옵션 애매, 캡챠면 결제하지 말고 보고.
- **¥400 초과 구매 승인 (사용자 12-03)**: OR-261202-000A(쿠팡 차파이 유자 녹차 15병×10, ¥63×10=¥630)는 사용자가 수량(150병 자가소비)과 관세(상품가 약 88달러라 면세, 소포 분할 불필요)를 확인하고 진행하기로 했다. 다음 회차에 구매한다(상한 ¥700, 공식점 개당 ¥63 유지일 때만, 오르면 보고). 집운은 25kg 안쪽 3~4상자로 나뉘고 수입신고는 B/L(소포)마다 1장. 이 주문 외 ¥400 초과는 여전히 결제 전 보고.
- **슬라이더·그림 캡차·访问异常(访问存在异常) 화면은 0회 시도 (사용자 규칙, 11-27 재확인)**: 자동 드래그도 손 드래그 흉내도 하지 않는다. 그 탭을 열어 둔 채 "타오바오 인증 필요 — 열어 둔 탭에서 슬라이더 한 번 부탁" 1회 보고(알림 purchase_blocked). 다음 회차엔 같은 상품 페이지를 새로 열지 말고 열어 둔 탭만 새로고침 1회로 풀렸는지 본다(반복 열기는 계정 위험 상승). 11-27 루틴이 두 번(11:15·21:00) 슬라이더를 밀었다가 실패한 사례.
7. 기록: `trade.tmall.com/detail/orderDetail.htm?bizOrderId={번호}` PDF → `POST /api/taobao-purchases {order_id, taobao_order_no, shop_name, item_url, items, paid_cny, purchased_at, pay_method:"alipay", pay_currency:"CNY", pay_amount, charged_krw, charged_status, charged_source, memo}` → `POST /api/orders/{id}/documents` (kind=purchase, purchase_id). FIN 지출은 서버가 자동 전송, 증빙 링크가 빠졌으면 `PATCH http://127.0.0.1:8300/svc/expenses/by-key/AGC-purchase-{id} {evidence:"해외 영수증", evidence_url:"https://agc-fe.vercel.app/api/orders/{id}/documents/{doc}/file"}` (키: HQ `/svc/api-credentials/by-code/fin_expense/values` 의 credential.secrets.agc).
8. 집운 묶음은 서버가 주문 들어올 때 자동으로 정한다 — 묶음 번호 **PRE_LP + 10자리**(2026-11-16). 같은 받는 사람(이름+우편번호)의 '모으는 중(open)' 묶음이 있으면 날짜 상관없이 합류, 예상 무게가 25kg(JIYUN_BUNDLE_MAX_KG)를 넘게 되면 새 묶음. 주문의 `bundle_key` = 묶음 번호. 확인만. 묶음 번호는 **에이전트 작업용**이라 사용자 화면에는 안 보인다(사용자 결정 2026-11-16) — 조회·보고는 API `GET /api/jiyun-bundles?status=active` 등(jiyun-rules '묶음 번호' 절).

9. **이슈 리포트 (2026-11-27):** 구매를 기록하면 서버가 실구매 1단위가와 매입가(price_cny)를 비교해 ±5% 이상이면 이슈(kind=cost_diff '매입가 차이')를 자동으로 남긴다 — 매입가는 바꾸지 않는다(고칠지는 사람이). 매 회차 `GET /api/issues?unreported=true` 로 새 이슈를 보고 **1회 보고**(대상 · 내용 한 줄) 뒤 `PATCH /api/issues/{id} {reported:true}`. 화면: 대시보드 › 이슈 리포트.

## 5. 중국 내 배송 · 창고 입고

tasks 의 cn_track(구매 cn_status ordered·shipped, 묶음 일부 입고)을 결제용 계정의 구매목록·물류 화면(`market.m.taobao.com/app/dinamic/pc-trade-logistics/home.html?orderId=`)에서 확인. 판매처 발송(운송장)·창고 입고가 새로 보이면 `PATCH /api/taobao-purchases/{id}` (cn_status shipped/arrived, cn_tracking_no, shipped_at/arrived_at — 화면의 실제 시각). **변화가 없어도 마지막 물류 문구는 `cn_last_text`(예: "已安检待入库 11-19 08:53")로 남긴다 — 메모에 물류 문구 목록을 적지 않는다.** PC 待集运 화면은 소포 목록이 안 보인다(앱 전용).
- **소포가 여러 개("N个包裹", 包裹1·包裹2)면**: `PATCH /api/taobao-purchases/{id} {package_count:N}` + 소포마다 `POST /api/taobao-purchases/{id}/packages {tracking_no, courier, status:"shipped"|"arrived", shipped_at, arrived_at, last_text}` (처음 추가하면 구매에 있던 운송장이 소포 1 로 자동 등록). 입고되면 `PATCH /api/taobao-purchases/packages/{pid} {status:"arrived", arrived_at}`. 서버가 전부 입고됐을 때만 구매를 arrived 로 바꾼다(일부만이면 cn_status arrived PATCH 는 409). 메모 태그 "[추가 소포 …]"는 더 쓰지 않는다.

## 6. 집운 (묶음 기준)

- **집운 결제 안내 = tasks 의 jiyun_pay_notice** (서버가 묶음 전부 입고 + 소포 전부 입고 + 아직 안내 안 함을 계산). 안내를 보내면 `POST /ops/bundles/{code}/notified {note:"받는 곳 {시·구}, 置顶 함"}` + 알림 `jiyun_pay_needed:{code}`. 그러면 다음 회차부터 jiyun_pay_wait(사용자 결제 대기)로 바뀜다. 구매 memo 태그 "[집운결제 안내 …]"는 더 쓰지 않는다. 아래는 그 규칙의 설명:
- **집운 결제 안내는 묶음 상자가 전부 입고됐을 때만 1회**: `/api/orders` 의 `progress.bundle.ready` 가 true(묶음 2건 이상) 또는 묶음 없는 주문의 소포 입고. 묶음 일부만 입고되면 결제 안내 금지 — "묶음 n/m 입고, 기다리는 중"으로만(같은 숫자 반복 보고 금지).
- **판매처가 한 구매를 소포 여러 개로 나눠 보낸 경우(사용자 규칙 2026-11-19): 소포가 전부 입고될 때까지 집운 결제 안내 금지.** AGC 구매기록은 운송장을 1개만 담아서, 첫 소포만 들어와도 묶음이 ready 로 보일 수 있다(11-19 OR-261117-0001 재스민차 12병×2박스: 첫 박스만 입고됐는데 안내 → 따로 결제돼 운임 2번). 그래서 입고 보고 전에 묶음의 구매마다 물류 화면(pc-trade-logistics)에서 **포장 개수("N个包裹", 탭 包裹1·包裹2)** 를 보고, 2개 이상이면 모든 운송장이 집운 창고 顺利入库 일 때만 안내한다. 추가 운송장은 구매 memo 에 "[추가 소포 {택배사} {운송장}]"로 적고, 일부만 입고되면 "소포 n/m 입고, 기다리는 중"으로만(보고는 처음 한 번). 주문 수량·묶음 수(예: ×2박스, 2개)가 2 이상이면 특히 꼭 확인.
- 안내 문구: "집운 결제 필요: {주문코드들} {상품} — 이 고객 소포만 한 묶음, 받는 곳 = 고객 주소(시·구까지), 알리페이 잔액, 30kg 이하로(넘으면 大件操作费 ¥60 → 약 3박스=25kg 단위로 나눠 묶기)". 입고된 그 회차에 바로 보낸다(발송 점수 대부분이 입고~결제 대기). **안내 끝에 꼭 붙인다: "결제 화면 주소는 맨 위(가장 최근 저장) 주소가 자동 선택돼요 — 받는 사람 이름 확인 후 결제"** (11-12 사고: 새 주문 고객 주소가 맨 위에 저장돼 있어 OR-261110-0001 집운이 다른 고객 주소로 결제됨 → 退款 후 재결제). **안내 보내기 전에 결제용 주소록(https://i.taobao.com/my_itaobao/receiver-address-pc)에서 그 고객 주소 행의 \"置顶\"을 눌러 한국 주소 중 맨 위로 올려 둔다**(주소가 27개 넘게 쌓여 묻힘, 11-14 사용자 \"저장 안 돼 있네\"). 사용자가 집운을 결제하면 그 회차에 상세(conso_order_detail?tradeId=…)의 收货地址 이름·시·구가 그 주문 고객과 같은지 반드시 보고, 다르면 AGC 기록 전에 바로 보고(拣货 전 退款/投诉 가능). 같은 주문 재보고 방지: 구매기록 memo 끝 "[집운결제 안내 YYYY-MM-DD HH:MM]".
- 보고는 묶음 번호로: "집운 결제 필요: PRE_LP… ({주문코드들}) …". 집운 결제 기록을 저장하면 그 묶음에 LP 번호가 붙고 상태가 '집운 결제'로 바뀐다(서버가 자동).
- 한 상자가 크게 늦어 따로 보내야 할 것 같으면 보고만(바꾸기는 사용자 결정 후 `POST /api/jiyun-bundles/move {order_id, target:null}` — target 은 다른 묶음 번호 PRE_LP… 또는 주문 코드). 묶음을 더 안 받으려면 `POST /api/jiyun-bundles/{code}/confirm`.
- 반품·취소로 환불 신청한 주문의 소포는 "반품 건 창고 도착 — 처리 결정 필요" 보고.
- 사용자가 결제한 집운 기록(conso_order_list 에 있는데 AGC `/api/jiyun-shipments?include_test=true` 에 LP 번호가 없는 것): `conso_order_detail?tradeId={집운주문번호}&channel=1` 에서 LP 번호·묶인 타오바오 주문·운송장·무게·운임·받는 곳 확인 → 운임 주문상세 PDF(`trade.taobao.com/trade/detail/trade_order_detail.htm?biz_order_id=`; 支付宝 vs 微信支付 확인) 저장 →
  - 주문 1건이면 `POST /api/jiyun-shipments`.
  - **여러 주문(같은 고객)이면 `POST /api/jiyun-shipments/bundle`** `{jiyun_no, orders:[{order_id, packages, weight_kg}], fee_cny(합계), pay_method, pay_currency, pay_amount(합계), charged_krw(합계), charged_status, charged_source, transport:"sea", requested_at}` — 금액은 무게 비율로 자동 분배, 번호 -2·-3 자동.
  - **실측 기록 (2026-11-18, 비공개)**: 같은 집운 상세(conso_order_detail)에 나오는 상자 **무게(重量, kg)와 가로·세로·높이(长·宽·高, cm)** 를 주문마다 `POST /api/option-measures` `{order_id, jiyun_no, weight_kg, length_cm, width_cm, height_cm, source:"jiyun"}` 로 넣는다(또는 `docker exec agc_app python -m scripts.measure_record --jiyun {LP…} --weight {kg} --l {cm} --w {cm} --h {cm}`). 소포별 크기가 따로 나오면 주문(소포)별로, 합포장 상자 하나만 나오면 첫 주문에 넣는다(서버가 합포장을 자동 표시해 평균에서 뺌). 크기가 화면에 없으면 무게만. 옵션·묶음 수는 주문 판매자 상품코드로 서버가 찾는다. 이 값은 보고·외부 출력에 쓰지 않는다.
  - 문서 업로드 kind=jiyun(jiyun_id), FIN AGC-jiyun-{id} 증빙 링크 '없음'이면 PATCH. 받는 곳이 고객이 아니면 바로 보고. 차·티백·차음료는 식품 요금(첫 1kg ¥33 + 0.5kg당 ¥2).

## 7. 출고 · 국내 송장 → 마켓 발송처리

- 집운 기록 중 kr_tracking_no 없는 것마다 트레이스 `https://detail.i56.taobao.com/trace/trace_detail.htm?tId={집운주문번호}&userId=3472039790` ("网络貌似出问题"면 2~3번 재시도). 출고됐으면 `PATCH /api/jiyun-shipments/{id} {status:"dispatched", dispatched_at, hbl: '最新物流单号'}` — **묶음이면 `PATCH /api/jiyun-shipments/{id}/bundle`** 로 묶음 전체에.
- **출고 즉시 송장 등록(11-10 사용자 "jiyun 보내면 바로 환불 불가 처리")**: 송장 전에는 쿠팡이 고객 취소를 자동 승인해 출고된 상자를 공짜로 받게 된다.
  - CJ 12자리(30…, kr.cjlogistics 200 — '방문예정'만 있어도 유효)면 국내 집화를 기다리지 말고 바로 발송처리.
  - 99 로 시작하는 투데이 번호(한국 도착 전 조회 404): 쿠팡·네이버 모두 출고 즉시 TODAY 코드로 한 번 시도. 성공하면 기록·보고, 거절되면 국내 이력 나오면 등록하고 거절 메시지 1회 보고(같은 시도 반복 금지). 네이버 굿서비스는 결제~발송처리 48시간 100점, 이후 12시간마다 −4점.
  - 그 밖의 번호는 `https://apis.tracker.delivery/carriers/{kr.today|kr.cjlogistics|kr.hanjin|kr.lotte|kr.logen|kr.epost|kr.kdexp}/tracks/{번호}` 200 인 택배사만 인정(약 1.5초 간격, 연달아 부르면 403).
- 택배사 코드: 투데이 TODAY, CJ대한통운 CJGLS, 한진 HANJIN, 롯데 HYUNDAI, 우체국 EPOST, 로젠 KGB, 경동 KDEXP.
- 쿠팡: AGC ship_unit_no=shipmentBoxId, order_no=orderId, market_option_id=vendorItemId → `POST /v2/providers/openapi/apis/api/v4/vendors/A01774978/orders/invoices` `{vendorId:"A01774978", orderSheetInvoiceApplyDtos:[{shipmentBoxId, orderId, vendorItemId, deliveryCompanyCode, invoiceNumber, splitShipping:false, preSplitShipped:false, estimatedShippingDate:""}]}` → `GET .../ordersheets/{shipmentBoxId}` status DEPARTURE 확인.
- 네이버: `POST {NAVER_BASE}/v1/pay-order/seller/product-orders/dispatch {dispatchProductOrders:[{productOrderId: line_no, deliveryMethod:"DELIVERY", deliveryCompanyCode, trackingNumber, dispatchDate: 지금 ISO+09:00}]}` → 조회로 확인.
- 그 뒤 AGC `PATCH {kr_tracking_no, kr_courier}`(묶음이면 bundle PATCH). 같은 고객 여러 주문이 한 상자면 같은 송장을 모두에. 허위 송장 금지(LP 번호·조회 안 되는 번호는 넣지 않음). 보고(주문코드·택배사·송장).

## 8. 수입식품 구매대행 수입신고 (최우선 — 빠뜨리면 시정명령 → 영업정지)

- **절차·칸 값은 `import-declaration.md` 를 매번 읽고 따른다.**
- 매 회차 `GET /api/import-declarations/pending` (집운 출고 · B/L 있음 · 통관 전 · 그 B/L 신고 없음).
- **pending 에 B/L 이 보이면 그 회차에 바로 사전신고(pre)를 낸다 — 관세청 화물 조회에 잡힐 때까지 기다리지 않는다**(11-12 사용자 "수입신고 하라고"). 사전신고는 선명·보관창고·입항일·반입일이 유니패스 고정값으로 자동 입력돼서 B/L 만 있으면 된다. 이미 입항(`customs.cargo_progress` 에 입항보고 수리)했으면 본신고(main). 통관은 보통 출고 이틀 뒤 저녁이라 늦으면 못 낸다.
- 같은 B/L 로 온 같은 고객 주문은 신고서 1장에 품목 여러 줄.
- 전송 후 처리현황 '기관발송(전송완료)' 확인 → `POST /api/import-declarations {order_ids, decl_no, kind, status:"sent", bl_no, vessel, arrival_date, items:[{name_en, maker_en, country, qty, unit}], seller_site, shipper_site}` + 신고서 캡처를 주문 증빙(`POST /api/orders/{id}/documents`, kind=import_decl). 낸 건 1회 보고.
- **제품 URL 은 우리 네이버 상품 상세 주소(로그인 없이 보임) + 품목 사진 첨부** — 티몰·타오바오 주소는 오류통보 사유(11-12).
- **매 회차 처리현황(신청일자 1주일)에서 '오류통보'를 찾는다** — 오류내역은 팝업 textarea 값. 보이면 그 회차에 고쳐서 새 원본으로 다시 내고(import-declaration.md 8절) 보고. 통관 전에 못 고치면 끝이다.
- 다음 회차부터 처리현황에서 접수·수리를 보면 `PATCH /api/import-declarations/{id} {status:"accepted"|"approved", receipt_no}`. 보완 요청이면 status "fix" + 보고.
- 통관(수입신고수리)까지 못 냈으면 `POST ... {status:"missed", kind:"main", bl_no, order_ids, memo:사유}` 기록하고 **바로 보고**.
- 유니패스 로그인·인증서에서 막히면 그 회차 멈추고 바로 보고(통관 전에 사람이 내야 함).

## 9. 취소 · 출고중지 · 반품 · 환불

- **취소 요청이 오면 먼저 집운 상태를 본다**:
  - (a) 집운 결제 전 + 타오바오 소포 창고 입고 전 → 승인(쿠팡 출고중지 `PUT .../returnRequests/{receiptId}/stoppedShipment {vendorId, receiptId, cancelCount}`, 네이버 `POST .../product-orders/{line_no}/claim/cancel/approve`) → 조회로 확인 → 보고 → 아래 타오바오 환불.
  - (b) 중국 창고에서 이미 출고 → **승인 금지**. 쿠팡 `PATCH .../returnRequests/{receiptId}/completedShipment {vendorId, receiptId, deliveryCompanyCode, invoiceNumber}`(이미출고 → 반품으로), 네이버는 그 송장으로 발송처리(취소 거부). 보고.
  - (c) 집운 결제됐는데 출고 전 → 승인하지 말고 보고(집운 취소 가능 여부는 사용자 판단).
- **쿠팡 취소·출고중지·반품 감지는 서버가 한다 (2026-11-19, 30분마다 auto:claims)**: returnRequests 최근 30일의 RU(출고중지 요청)·UC(반품 접수)·CC 인데 releaseStopStatus "미처리" 를 찾아 알림 kind claim(level action, key `claim:coupang:{receiptId}:{stop|return|unrel}`, 본문에 접수 시각·사유·중국 출고 여부)을 올리고, 처리돼 목록에서 빠지면 자동으로 끝낸다. → 루틴은 tasks 의 claim(열린 auto:claims 알림 포함)을 위 (a)(b)(c) 규칙대로 처리한다(승인·거부·이미출고 판단은 AI). 직접 RU·CC 를 매 회차 조회하지 않는다. 네이버 클레임과 AGC stage cancelled 후속(cancel_followup)은 그대로. (참고 — 예전 방식: 쿠팡은 발주확인 뒤 고객 앱 취소가 RU 없이 바로 CC(RETURNS_COMPLETED)가 됨, 11-13 누락 사고. CC 의 releaseStopStatus "미처리"면 Wing 출고중지요청 목록에 남음 → 중국 출고 전이면 `PUT .../returnRequests/{receiptId}/stoppedShipment` 승인.)
- 서버 감지가 멈춘 것 같으면(알림이 몇 시간째 전혀 안 생기는데 Wing 에 요청이 보임) 예비로 `GET .../returnRequests?createdAtFrom={30일 전}&createdAtTo={오늘}&status=RU` 또는 Wing(https://wing.coupang.com/tenants/sfl-portal/stop-shipment/list, HQ #2) 를 보고 보고한다.
- **(11-29 사용자 변경 "취소할 수 있는 건 취소해야지 재고로 하지 말고") 판매처가 이미 보낸 뒤라도 집운 결제 전이면 먼저 退款 신청(구매목록 退换 → 未收到货 · 不想要了 · 설명 "客户取消订单，请拦截快递退回") 후 refund_status requested 기록. 판매처가 거절하거나 창고에 입고된 뒤 退款이 안 될 때만 아래 재고 방식으로.** (이전 규칙, 이제 예외에만) 판매처가 이미 보낸 뒤 취소는 집운 재고로 (2026-11-18): 마켓 출고중지는 (a)대로 승인하고, 타오바오 환불 신청 대신 `POST /api/jiyun-stock {purchase_id, memo:"{주문코드} 고객 취소({사유}), 판매처 발송 {택배사} {운송장}"}` → 다음 같은 상품 주문에 4-5대로 씀. 보관 중인 구매는 매출 현황에서 손실로 안 셈. **14일 넘게 안 쓰인 재고는 1회 보고**(반품 `PATCH /api/jiyun-stock/{id} {status:"returned"}` 또는 손실 `written_off` 은 사용자 결정). 판매처 미발송이면 아래 退款 그대로.
- 타오바오 환불(결제용): 클레임 완료 + 소포 창고 입고 전이면 주문상세 → '退换/退款' → 未收到货 · 不想要了 · 전액 · 退款说明("客户取消了订单，包裹还在运输途中（{택배사} {운송장}），麻烦帮忙拦截退回，谢谢！" / 미발송 "客户取消了订单，请不要发货，谢谢！") → 提交 → 退款编号 확인 → 구매기록 memo "[退款 신청 YYYY-MM-DD HH:MM] 退款编号 …, ¥금액, 사유" → 보고. 이미 입고·집운·출고면 신청하지 말고 보고만. 요청 단계 클레임은 한 번만 보고.
- **환불 상태는 구매 칸에 (2026-11-19)**: 신청하면 `PATCH /api/taobao-purchases/{id} {refund_status:"requested", refund_no, refund_cny}`, 退款成功이면 `{refund_status:"success"}`, 거절이면 `"rejected"`(시각은 서버가 채움). memo 줄은 사람이 읽기 용으로 계속 남겨도 되지만, 할 일 계산(cancel_followup · refund_wait)은 refund_status 를 본다.
- 환불 추적: https://refund2.taobao.com/dispute/buyerDisputeList.htm — 거절·추가 요구는 바로 보고, 退款成功 새로 보이면 memo "[退款成功 YYYY-MM-DD HH:MM] ¥금액" + 보고.
- FIN 환불 줄(11-07): 원 지출은 두고 음수 줄 `POST http://127.0.0.1:8300/svc/expenses` — ext_key 원+"-refund", spent_on 환불일, amount −원화, foreign_amount "−위안", 나머지는 원 지출과 같게, purpose "{주문코드} 상품 구매 환불 (사유)". 잔액 결제분은 退款成功 즉시, 카드분은 FIN 카드 취소가 보인 뒤.

## 10. 발송기한(출고지연) 관리 — 테스트 주문 포함

- `GET /api/orders?stage=processing&include_test=true`(received 도). 마켓에 국내 송장이 없는 주문마다 ship_due_at(KST 날짜).
- 조회되는 번호가 있으면 기한 전이라도 바로 발송처리(테스트 상자도).
- tasks 의 deadline 항목(alerted=false 인 것)만 본다. 알리면 알림 `deadline_{stage}:{코드}` + `POST /ops/orders/{id}/mark {deadline_stage}`. 아래 문구 기준은 그대로.
- D-3 에 송장 없음 → 1회 보고("발송기한 임박: {코드} {마켓} 기한 {M/D}, 현재 위치 … — 쿠팡은 Wing '배송지연안내' 필요 / 네이버는 발송지연 1회 이미 사용"). D-1 에 한 번 더. 지나면 "출고지연 발생" 보고. 같은 단계 반복 금지는 deadline_stage 와 알림 key 가 막는다(루틴 메모에 적지 않음).

## 10-1. 주문 놓침 점검 — 하루 한 번 04:30 정식 점검 회차에만 (2026-11-19)

**KST 04:30~04:59 에 시작한 회차**(check-mode kst 시각으로 판단 — 다른 이유로 full 이 나와 reasons 에 '하루 한 번'이 안 보여도)에서, 4~10절을 끝낸 뒤 마지막으로 한다. 서버 할 일(/ops/tasks)이 못 잡는 빈틈을 찾는 게 목적.
- **수집 누락**: 쿠팡 ordersheets(ACCEPT·INSTRUCT, 최근 2일)와 네이버 last-changed-statuses(PAYED, 최근 24시간)를 마켓 API 로 직접 조회 → AGC market_order 에 없는 주문이 있는지. 마지막 주문 수집(OrderSyncRun)이 30분 넘게 멈췄는지.
- **멈춘 주문**: 발주확인 1시간↑ 안 됨 / 발주확인 뒤 3시간↑ 구매 없음(재고 사용 포함) / 네이버 발송지연 미신청 / 구매 48시간↑ 판매처 미발송 / 입고 뒤 집운 안내 없음(남은 소포 포함) / 집운 결제 3일↑ 미출고 / 출고 뒤 마켓 송장 없음 / 출고 B/L 수입신고 없음 / 오류통보 미처리 / 취소 주문의 환불·재고 처리 빠짐 / 쿠팡 releaseStopStatus '미처리'.
- **서버 대조**: 위에서 찾은 문제가 /ops/tasks 에 나오는지. 안 나오면 '서버 계산 빈틈'.
- **루틴 건강**: aside.sessions.list 로 이 루틴의 지난 24시간 회차 중 오류 종료·같은 이유(리서치 계정·로그아웃)로 2시간↑ 막힌 구간, 하루 비용 합계(assistant usage.cost.total).
- 찾은 문제는 그 회차에서 이 문서 규칙대로 바로 처리하고, 알림 `risk:{종류}:{대상}`(kind risk)으로 올려 보고. 코드·플레이북 수정이 필요한 빈틈은 '수정 필요'로 보고(수정은 부모 세션). 문제가 없으면 보고에 "주문 놓침 점검: 이상 없음 (하루 비용 $x)" 한 줄만.

## 10-2. 매입가 어긋남 점검 — 하루 한 번 04:30 정식 점검 회차에만 (2026-11-22 사용자 'ㄱㄱ')

> 가격 계산은 product_option.price_cny(가격조사 때 본 값)로 한다. 실제로는 쿠폰·할인으로 더 싸게 사는 일이 많아(11-22 루이싱 캡슐 ¥99→¥69, 과일C ¥19.9→¥9.9) 판매가가 높게 잡히고 최저가 경쟁에서 진다. 실제 결제가가 10% 이상 싸면 알린다.

최근 30일 주문의 타오바오 실결제(paid_cny 합)와 기준 매입가(price_cny × 묶음 수 × 수량)를 비교한다 (agc_db, 테스트 주문 제외):
```sql
with o as (select mo.id, mo.code, mo.quantity, mo.market, mo.market_product_id, mo.market_option_id from market_order mo
  where coalesce(mo.is_test,false)=false and mo.ordered_at > now() - interval '30 days'),
m as (select o.*, (it->>'option_id')::int option_id, coalesce((it->>'bundle_qty')::int,1) bq from o
  join market_listing ml on ml.deleted_at is null and ml.platform=o.market
   and ((o.market='coupang' and ml.items @> jsonb_build_array(jsonb_build_object('market_item_id', o.market_option_id)))
     or (o.market='naver' and ml.market_product_id=o.market_product_id))
  cross join lateral jsonb_array_elements(ml.items) it where o.market='naver' or it->>'market_item_id'=o.market_option_id),
p as (select order_id, sum(paid_cny - coalesce(refund_cny,0)) paid from taobao_purchase where deleted_at is null and paid_cny>0
  and coalesce(refund_status,'none') <> 'success' and coalesce(cn_status,'') not in ('cancelled','problem') group by 1)   -- 환불 끝남·취소·시험(problem) 구매는 뺀다 (11-23 OR-261113-0002 오탐)
select po.product_id, po.id option_id, po.option1, po.price_cny, max(round(p.paid/(m.bq*m.quantity),2)) last_unit_paid, count(*) n
from m join p on p.order_id=m.id join product_option po on po.id=m.option_id
where p.paid < po.price_cny*m.bq*m.quantity*0.9 or p.paid > po.price_cny*m.bq*m.quantity*1.1 group by 1,2,3,4 order by 1,2;
```
- **반대 방향도 본다 (2026-11-22 할인가 기준 결정)**: 실제가 10%↑ 비싸면 할인이 끝난 것 → 알림 `buy_dearer:{option_id}:{last_unit_paid}`(level warn) "할인 끝남: … 기준 ¥{price_cny} → 실제 ¥{last_unit_paid}, 이 값으로 다시 계산하면 판매가 ↑ 필요".
- 옵션마다 알림 `buy_cheaper:{option_id}:{last_unit_paid}`(kind risk, level info) → new 인 것만 보고: "매입가 어긋남: {제품} {옵션} 기준 ¥{price_cny} → 실제 ¥{last_unit_paid} ({n}건). 이 값으로 다시 계산하면 판매가 ↓ 가능".
- **가격·price_cny 는 바꾸지 않는다** (가격 변경은 사용자 결정). 홍바오(0원)·재고 사용 주문은 paid 가 0 이라 자동으로 빠진다.
## 11. 끝내기

- 탭은 openTab/closeTab 만, 끝나면 연 탭 닫기(로그인 화면 탭은 남김). 사용자 탭은 닫지 않는다.
- 같은 동작 2~3번 실패하면 멈추고 보고.
- 결제·발송처리·환불 신청·수입신고를 했으면 보고에 주문코드·금액·번호·결제 수단(잔액/카드)을 넣는다.
- 루틴 메모는 '최신 회차' 한 단락만 덮어쓴다: 처리한 일(주문코드·번호), 막힌 것, 새로 배운 요령. '다음:' · max 번호 · '보고함' · 물류 문구 목록은 적지 않는다(그건 tasks · alerts · DB 칸이 안다). 규칙은 이 문서.
- **리서치 중 표시 (2026-12-01)**: C:\Users\iwill\AGC\tools\taobao_research.lock 파일이 있으면 리서처가 PC를 리서치 계정(eido_pur)으로 쓰는 중이다. 이때 새 주문은 발주확인까지만 하고 구매·집운 결제는 '결제 계정 복구 대기'로 한 번만 보고한다(계정 임의 전환·로그아웃 금지). 파일이 사라지면 결제 계정 로그인(ediopur01) 확인 후 밀린 구매를 진행한다.
- **창고에 남은 사은품은 사용자 몫 (사용자 12-02 "걍 기다려 나중에 내가 사는거 있음 나한테 보내")**: 본품만 먼저 결제하고 남은 사은품 소포(헤이티 轻果茶 4병 · OR-261130-0003 광양 고객 과일차 4병 등)는 창고에 계속 둔다. 별도 운임을 내서 따로 보내지 않는다. 나중에 사용자가 직접 사는 물건(사용자 본인 주문)이 있으면 그 집운에 같이 넣어 사용자에게 보낸다. 루틴은 사용자 본인 주문이 생기면 창고에 남은 사은품 목록을 1회 알린다. 같은 고객이 다시 주문하면 그 고객 쪽에도 넣을 수 있지만 사용자 몫이 우선이다.
- **농부산천 공식점(农夫山泉官方旗舰店) 집운 발송 중단 (2026-12-03)**: 판매처 공지(12-01 02:19 자동안내, 12-03 12:01 개별 안내, 12-03 12:38 판매처 답변 "长期的，一直都有这个提示" = 오래된 상시 정책이라 다시 열릴 가능성 낮음, 이전엔 집행이 느슨했던 것으로 보임)로 港澳台·모든 집운 창고(转运仓·代发 포함) 발송을 하지 않는다. 결제 화면 跨境段物流方式 가 집운·직배송 모두 '所有商品均不支持'(리서치·결제 두 계정 동일). 12-03 00:29 이전에 산 미발송 구매 145·147·148 은 환불 신청(退款 297254822462347876·297145383252347876·297483745019347876) 하고 다른 판매처에서 다시 산다. 앞으로 차파이 15병 등은 공식점이 아닌 판매처(合谦食品专营店 등 집운 가능한 곳)에서 산다 — 개당 ¥68 안팎. 이 때문에 ¥400 초과가 되는 큰 구매(OR-261202-000A 10세트 등)는 총액 ¥760 이하면 승인된 것으로 보고 사도 된다(사용자 12-03 '그냥 해야지' 연장). 환불이 들어오면 장부(알리페이 환불 반환·FIN 환불 줄)를 규칙대로 반영한다.
- **차파이 대체 구매처 (리서처 조사 12-03, 결제 화면에서 집운-해운 선택 가능 확인, 수량 제한 없음)**: 500ml×15병(상품 27) 개당 ¥63 — 1순위 壹言专卖店 https://detail.tmall.com/item.htm?id=1020054210139 (또는 같은 가게 1007762169530, 6맛 전부), 2순위 首诚专卖店 892179348100 (청포도 옵션 미확인), 3순위 欢乐开怀旗舰店 1057925114299 (청포도 품절). 합겸 ¥68(878023923669)은 이 셋이 안 될 때만. 900ml×12병(상품 439) ¥72 — 首诚专卖店 761784688597, 麦番专卖店 976799663366. 미니 250ml×12병(상품 440) — 淘宝农场 ¥25.9 1096712464513(자몽 재스민만 재고), 首诚专卖店 ¥29.5 880233714249(복숭아), 奔奔鸭食品专营店 ¥29.5 726456271551(레몬홍차·청포도). 주문 직전 결제 화면에서 집운-해운이 선택되는지 매번 확인하고, 개당 ¥75(900ml ¥80) 넘으면 보고한다. 12-03 12:09~ 합겸에서 ¥68로 산 5건(149~152)은 더 싼 곳을 몰라서였다.
- **푸주(상품 626) 2봉 단위 발송 (사용자 12-03)**: 十月稻田 官方 두 곳은 한국 집운 불가, 대체 山隅食集 '【高蛋白 实力派】十月稻田 腐竹段250g*2袋'(500g, ¥23.74, 집운 창고 기본 주소로 배송 후 고객 한국 주소로 집운 결제)로 OR-261203-0002 를 샀다(구매 155, 타오바오 3317046493049038065). 최소 구매 단위가 2봉이라 고객 주문이 1봉이어도 2봉(500g)을 보낸다. **수입신고 품목은 실제 발송 수량 2봉(500g)으로 낸다.** 고객이 2봉 온 걸 물으면 사실대로 '판매처 최소 구매 단위가 2봉이라 추가 비용 없이 2봉을 보내드렸어요'로 답한다(판매처 1+1 행사라고 단정하지 않음). 푸주 옵션 1563·1564 원가는 ¥23.74 로 맞추고 자사몰 가격 재계산함. 영수증은 PC 접속 이상이 풀리면 주문서 PDF 로 붙인다.
- **타오바오 구매·조회는 폰으로 (사용자 12-03 "이번에 되면 앞으로 구매 계정 조회·구매는 다 핸드폰으로 진행")**: PC 결제 계정이 12-03 13:5x 부터 상품 페이지에서 '访问异常' 경고를 받았다(주문 상세·결제 화면은 열림). 앞으로 상품 페이지 조회·옵션 확인·대체 판매처 탐색·구매는 에이전트 폰 앱(결제 계정)으로 하고, PC 는 주문 상세·영수증 PDF·환불 처리·주소록 같은 계정 화면에만 쓴다. **정리(사용자 12-03 "루틴은 PC로 두고 당분간 핸드폰으로 진행해야할듯")**: 30분 점검 루틴의 새 주문 구매는 지금처럼 PC 에서 하고, 부모 세션·서브에이전트가 따로 하는 구매·상품 조회·대체 판매처 탐색은 PC 접속 이상이 풀릴 때까지(당분간) 폰으로 한다. 루틴과 폰 작업이 같은 주문을 겹쳐 사지 않게, 폰으로 구매하기 전에 AGC 구매 기록 중복을 확인하고 구매 직후 바로 기록한다. 폰 조작은 한 번에 한 세션(phone.lock). 결제 방식은 주문 확인 화면에서 먼저 알리페이 계좌 잔액을 고른다(위챗·카드 금지, 미결제 주문의 결제 방식은 못 바꿈).
- **동일 제품 4개 이상 주문은 나눠서 산다 (사용자 12-03 "동일 제품 4개 이상 구매할 시 나눠서 구매, 어제 10박스 들어온 것 때문인 것 같은데")**: 같은 상품·같은 옵션이 한 주문에 수량 4개 이상이면 타오바오에서 **3개 단위로 쪼개 별도 주문(결제)으로** 산다(예: 10세트 → 3+3+3+1). 가능하면 판매처도 둘 이상으로 나누고, 같은 판매처면 한 번에 한 결제씩 따로 한다. 이유: 한 번에 크게 사면 판매처가 소포를 수십 개로 쪼개 보내(12-02 000A 10세트 → 소포 10개), 입고 대기·집운 결제·수입신고가 늘어지고 공식점이 대량 구매를 막을 수 있다. 쪼갠 주문마다 AGC 구매 기록을 따로 남기고(메모에 '분할 n/N'), 집운은 같은 고객 소포를 25kg 안쪽으로 묶어 결제한다. ¥400 초과 승인 한도는 쪼갠 주문 합계 기준으로 본다. 쪼갠 주문 사이에는 구매 기록 중복 확인을 주문 번호(수량 합계)로 한다. **분할은 구매 단계에만 적용하고, 집운 결제는 같은 고객 소포가 전부 창고에 들어온 뒤 한 회차에 한꺼번에 진행한다**(사용자 12-03 "집운 때만 한번에 진행하면 될듯"): 25kg 안쪽 상자 단위로 묶어 같은 회차에 연달아 결제하고, 일부만 먼저 결제하지 않는다(사은품 소포 규칙은 그대로).
- **구매는 1차 공식몰 먼저, 안 되면 2차 판매처 (사용자 12-04 "이번에 구매하기 전에 기존 공식몰에서 구매 가능한가 먼저 확인하고 안되면 2차 판매처 이용")**: 조사 링크(price_survey.taobao_url)는 기존 공식몰(1차)로 되돌려 두었다(12-03 에 2차 링크로 바꿨던 것을 12-04 원복, backups\sourcing_url_before_20261203.json). 새 주문을 사기 전에 매번 1차 공식몰 결제 화면에서 한국 주소 선택 시 집운-해운이 선택되는지 먼저 확인하고(주문 제출 없이 확인 화면까지), 되면 거기서 사고, 안 되면(`所有商品均不支持`·`暂不能购买`·`韩国不可售卖`·무재고) 아래 2차 판매처로 간다. 1차가 다시 열릴 수도 있으니 이전 결과를 믿지 말고 매번 확인한다. **2차 판매처:** 차지 원엽 티백 2박스(312, 1차 CHAGEE霸王茶姬官方旗舰店 995168646646) → OcuWell HUB 1074196710448 조합 '花田乌龙+伯牙绝弦 2袋' ¥66(12-03 구매 162; 다른 조합은 별도 확인, 정품 확인 불가 비공식 기업 가게); 차파이 500ml×15병(27, 1차 농부산천 618364890369) → 壹言专卖店 1020054210139 ¥63(2순위 首诚专卖店 892179348100, 3순위 欢乐开怀 1057925114299, 합겸 878023923669 ¥68은 마지막); 차파이 900ml×12(439, 1차 903071894259) → 首诚专卖店 761784688597 ¥72, 麦番专卖店 976799663366 ¥72; 헤이티 50% 과즙차(311, 1차 喜茶官方旗舰店 843521978531) → 惠尔饮食品专营店 712695209988 15병 상자 ¥73.5; 푸주(626, 1차 十月稻田 官方旗舰店 1016486718342) → 山隅食集 250g×2袋 ¥23.74(구매 156). 2차 판매처도 결제 화면에서 집운-해운(또는 창고 주소 카드+고객 이름) 선택 가능 여부를 확인하고, 합계가 기록 매입가의 +20%를 넘으면 보고한다.
- **타오바오 미결제 주문(待付款)을 임의로 취소하지 않는다 (12-03 23:15 사고)**: 다른 세션(루틴·서브에이전트·사용자)이 방금 만든 미결제 주문일 수 있다. 모르는 미결제 주문을 보면 AGC 주문·구매 기록과 대조하고, 모르는 것은 취소하지 말고 보고만 한다. 구매 직전·직후에는 PC 탭에서 다른 일을 하지 않는다. 12-03 23:23 포크가 루틴의 OR-261203-000B 趣多多 주문(3317045737083028883)을 실수 주문으로 보고 취소해 루틴이 다시 주문했다(결제 직전이라 손실 없음).
- **푸주 OR-261203-0002 는 2봉(250g×2袋) 모두 고객에게 보낸다 (사용자 12-04 "두개 다 보내")**: 주문은 1봉 옵션이지만 구매한 山隅食集 소포(구매 156, 250g×2袋)를 쪼개 남기지 않고 통째로 그 고객 집운 결제에 넣어 보낸다. 쿠팡·네이버·자사몰 주문 수량은 그대로 두고, 수입신고 품목 수량은 실제 발송 기준(2봉, 500g)으로 낸다. 입고되면 고객 주소로 결제하고(받는 사람 이름 대조), 소포가 창고 주소 카드(수취인=고객 이름)로 들어와 있어 같은 고객 이름으로 맞춰 결제한다.
- **물류 화면은 건당 6~10초(무작위) 간격으로 연다 (사용자 12-04 "건당 대기만 하고 한 회차 최대 제한은 하지마")**: 12-04 17:15 에 20건쯤 연달아 열다가 슬라이더가 떴다(건당 2.5초 간격). 집운 추적 화면·구매 물류 화면(pc-trade-logistics)·구매목록 조회 모두 한 건을 연 뒤 6~10초(6000 + Math.random()*4000ms) 기다렸다가 다음 건으로 간다. **한 회차 조회 개수는 제한하지 않는다**(예전 제안 12건 상한은 하지 않기로 함). 슬라이더·접속 이상이 뜨면 그 즉시 멈추고 탭을 닫고 못 본 건은 다음 회차로 넘긴다(계속 열지 않음).
- **같은 주문을 루틴과 폰 세션이 동시에 사지 않게 '구매 중' 표시 (12-04 18:08 중복 구매 사고)**: 부모 세션·서브에이전트가 폰으로 어떤 주문을 사기 시작하면 C:\Users\iwill\AGC\tools\buying_{주문코드}.lock 파일(내용: 세션·시각)을 먼저 만들고, AGC 구매 기록을 남긴 직후 지운다. 루틴은 구매 전에 tools 폴더에 그 주문 코드의 buying lock 이 있고 수정 시각이 40분 이내면 그 주문을 사지 말고 '다른 세션이 구매 중'으로 넘긴다(이 경우 다음 회차에 구매 기록이 생겼는지만 본다). 12-04 18:08 에 OR-261203-0008 을 폰 세션(구매 168, ¥66)과 루틴(구매 169, ¥69, 3317225304086028883)이 동시에 샀고 루틴 쪽 169 를 환불 신청했다. 구매 직전에는 AGC 구매 기록 중복 확인에 더해 이 lock 도 확인한다.
- **구매 직전 최근 40분 안 같은 주문의 구매 기록도 본다 (12-05 08:00 리마인드 제안 반영)**: buying lock 파일 확인에 더해, AGC 에서 그 주문의 구매 기록(GET /api/taobao-purchases?order_id=)을 새로 한 번 조회해 최근 40분 안(created_at) 환불 신청 중이 아닌 구매 기록이 있으면 사지 않고 '다른 세션이 이미 구매'로 넘긴다. 폰 세션의 구매 기록이 결제 후 몇 분 늦게 생길 수 있으니(12-04 18:08 사고), 할 일 목록에 '구매 기록 없음'으로 떠도 결제 직전에 이 조회를 한 번 더 한다.
- **원산지는 제조사 국가 기준으로 쓴다 (2026-12-05)**: 상세·쿠팡 '생산자 및 소재지'·네이버 originAreaCode·수입신고 제조국을 모두 같은 값으로 맞춘다. 중국으로 기본 입력하지 말고 제조사·라벨을 먼저 본다. 융푸 플래시브루(상품 563·772·774·778)는 제조사가 일본 ハニー珈琲株式会社라 **일본**이다(네이버 일본 코드 0200036, 중국 0200037 — /v1/product-origin-areas 로 확인). 이미 올린 563 은 네이버 그룹 58910659·쿠팡 16476290648·704·769 의 원산지를 12-05 에 일본으로 고쳤고, 상세 이미지 속 원산지 글자는 아직 중국이라 다음 상세 이미지 교체 때 같이 바꾼다. 새 등록 스크립트는 상세 '원산지' 값에서 코드를 읽는다(origin_code).
- **한국 주소 구매는 매번 확인 화면에서 지급 수단을 '支付宝(大陆版)'로 바꾼다 (12-05 자사몰 OR-261205-0004 위챗 잠금 사고)**: 고객 한국 주소를 고르면 지급 수단이 '카드(원화)·카카오페이·韩元支付' 해외 결제 흐름으로 바뀌어 立即支付 가 위챗·카드로 넘어간다(위챗으로 넘어간 주문은 미결제 상태에서 결제 수단을 못 바꾼다 → 취소 후 재구매). 立即支付 를 누르기 전에 항상 지급 수단이 '支付宝(大陆版)' 이고 선택(체크)됐는지 확인하고, 아니면 눌러서 바꾼다. 안 바뀌면 결제하지 않는다. 또 판매처가 '限购'(한도 초과)·'暂不提供配送服务'(한국 주소 일시 차단)이면 그 판매처는 이 회차 쓰지 말고 다음 후보로 간다(12-03·12-04 밤에 통과한 같은 주소가 12-05 낮에 차단된 사례: 欢乐开怀 1057281363294).
- **고객 취소 후 극속환불이 먼저 들어온 소포는 재고로 둔다 (12-06 16:30 사용자 위임 판단, OR-261203-000B 취둬둬 쿠키)**: 쿠팡 출고중지 승인 + 타오바오 환불이 소포 창고 도착 전에 끝났고(极速退款 ¥26.80) 판매처가 반품을 요구하지 않으면, 소포는 반품하지 않고 창고 재고로 두고 집운 결제도 하지 않는다(국내 반품 배송비가 상품값보다 큼). 판매처가 반품을 요구하면 그때 다시 판단하고 보고. 같은 상품 주문이 들어오면 이 재고를 먼저 쓴다. 이 건은 '판단 필요'로 다시 올리지 않는다.
- **웨이룽(卫龙) OR-261206-0003 — 대기 해제 (12-06 19:30)**: 사용자가 淘宝农场 1097008104746(skuId 6316389346200, 4口味 40包 400g, ¥19.86)을 고객 한국 주소로 직접 구매해 성공했다(구매 181, 타오바오 3316615718200074075, 집운-해운 확인). 같은 시각 다른 세션은 같은 가게 한국 주소 결제 버튼이 회색이라 막힌 것으로 봤으나 원인 미확정(사용자 폰 구매는 됨). 조사 링크(상품 437)는 淘宝农场로 갱신. 앞으로 웨이룽 주문은 이 링크를 첫 시도처로 하고, 막히면 같은 방식으로 재확인한다(하루 두 번 확인 규칙 폐지).
- **(사용자 12-06 지시, 위 '1차 공식몰 먼저' 규칙을 이렇게 바꿈) 공식점이 막힌 제품은 다른 곳을 찾아 구매하고, 조사 링크(price_survey.taobao_url)를 '구매한 사이트'로 갱신한다 — 같은 가격대에서 싼 곳으로**: ① 조사 링크의 판매처가 한국 주소 집운-해운이 막혀 있으면(所有商品均不支持·当前商品无可支持的运送方式·결제 버튼 회색·한도 초과·무재고·暂不提供配送服务) 같은 구성의 다른 가게(天猫 공식·기업·대리점, 평점·판매량 있는 곳, 정체불명 개인 가게 제외)를 찾아 구매한다. 가격이 기록 매입가 ±20% 안이면 그중 가장 싼 곳. ② 구매에 성공하면 같은 회차에 그 상품의 최신 price_survey.taobao_url 을 산 가게의 상품 링크(구매 기록 item_url)로 바꾼다(옵션이 여러 개인 상품은 산 가게에 없는 옵션이 있을 수 있으니, 다음 구매 때 그 옵션이 없으면 이전 링크로 간다). 바꾸기 전 이전 링크를 backups\sourcing_url_before_{날짜}.json 에 저장하고 구매 기록 메모에 '조사 링크 갱신: 이전→새' 를 남긴다. ③ 갱신된 링크가 다음 구매의 첫 시도처다(매번 옛 1차 재확인은 하지 않음). 갱신된 링크도 막히면 다시 다른 곳을 찾아 같은 방식으로 갱신한다. ④ 매입가(price_cny)·판매가는 이 규칙으로 바꾸지 않는다(가격 변경은 사용자 결정). 12-06 에 갱신한 링크: 동방수엽(24)→季悦食品专营店 898548853785, 헤이티(311)→惠尔饮食品专营店 712695209988, 차지(312)→OcuWell HUB 1074196710448, 차파이 900ml(439)→首诚专卖店 761784688597. 차파이 500ml(27)는 12-05 에 1차 농부산천(618364890369)이 같은 ¥63 으로 열려 그대로 둔다. 푸주(626)·웨이룽(OR-261206-0003)은 구매가 성공하면 그때 갱신.
- (12-06 19:50 보정) 푸주(626, PR-261128-0007)는 구매 156 이 성공해서 조사 링크를 산 가게 山隅食集 상품 https://item.taobao.com/item.htm?id=1097444141344 (250g×2袋 ¥23.74)로 갱신했다(이전 링크 백업 backups\sourcing_url_before_20261206b.json). 웨이룽(OR-261206-0003)만 구매 성공 뒤 갱신 대기.
- **PC 에서 타오바오 상품 페이지(detail.tmall.com·item.taobao.com)를 열면 PC 타오바오가 로그아웃된다 — 루틴도 구매·상품 조회는 폰으로 (12-06 22:30 사고, 2회 연속 로그아웃)**: 12-03 13:5x 부터 PC 상품 페이지에 '访问异常' 경고가 뜨던 것과 같은 계열이다. 루틴도 새 주문 구매·상품 확인은 폰으로 한다(phone.lock 확인·기록 규칙 그대로, 폰이 20분 안 잠금이면 다음 회차). PC 는 주소록·주문 상세·물류·집운·영수증 PDF 화면만 쓴다. PC 가 로그아웃되면 폰 QR 복구는 1회만(같은 시도를 반복하지 않는다).
- **(사용자 12-07, '환치기로 법적 리스크 잡힐 바엔 카드로 하는 게 낫다') 알리페이 잔액 부족하면 알리페이 안의 연동 현대카드로 결제하고 구매·집운 결제를 미루지 않는다 — 11-23 '카드 결제 금지' 규칙을 대체**: 카드는 알리페이 캐셔의 기본 지급 수단(VISA****8904)만 쓰고(위안당 약 203~205원, 잔액 약 201원보다 1~2% 비쌈), 타오바오 앱 첫 화면의 카드(원화)·카카오페이·韩元支付·위챗은 쓰지 않는다. 구매 기록은 pay_method alipay, charged_status approved, charged_source '추정: 알리페이 연동 현대카드, 위안×204, 카드 승인 대조 전' 으로 두면 서버가 FIN 카드 승인 내역과 10분마다 맞춘다(승인 확정 시 charged_krw 가 승인액으로 바뀜). 카드로 낸 건은 보고에 주문코드·¥ 로 한 줄 남긴다. 충전 기록(/alipay-balance/topups)이 생기면 다시 잔액 우선. 잔액이 모자라 대기시켰던 12-07 건(OR-261207-000B 오레오, 000C 차파이, 집운 OR-261205-0001·0002 등)은 이 규칙으로 바로 처리한다.
- **(사용자 12-07 23:00 — 위 12-03 '구매·조회는 폰으로', 12-06 22:30 'PC 상품 페이지 로그아웃·구매는 폰' 규칙을 대체) 상품 구매·조회는 웹(PC)이 우선, 집운 결제는 앱(폰)**: ① **타오바오 상품 구매는 PC 웹으로 한다** — 상품 페이지(detail.tmall.com/item.htm?id=…) → 옵션 선택 → 领券购买/立即购买 → 확인 화면(uy.tmall.com/order/confirm_order.htm)에서 ⓐ 받는 곳은 주문 고객 한국 주소 카드(주소록 상단 고정, 이름 첫·끝 글자·시 일치 확인; 창고 주소 카드 금지) ⓑ 跨境段物流方式 集运-海运 선택(直邮-海运 기본 선택일 수 있으니 반드시 바꿀 것) ⓒ 오른쪽 결제 통화 人民币 체크(韩元KRW及其他币种가 체크돼 있으면 풀기 — 레이아웃이 바뀌니 선택 후 스크린샷으로 다시 확인) ⓓ 데이터 전송 동의 체크 ⓔ 提交订单 → 캐셔에서 其他方式付款 → 账户余额 라디오(잔액이 결제액보다 작으면 VISA****8904 기본 카드) → 결제 비밀번호(HQ company-info 17, #input_otp 가 안 잡히면 첫 칸을 클릭하고 키보드 입력) → 确认. 12-07 OR-261207-000D(小南风 335ml ¥51.30)가 PC 웹으로 성공했고 PC 로그아웃도 없었다(같은 상품이 폰 앱에서는 결제 버튼이 회색). ② **폰 앱은 집운 운임 결제(待集运 → 去集运付款)와, PC 웹이 막힐 때의 보조 구매에만 쓴다.** ③ PC 상품 페이지에서 访问异常 경고가 뜨거나 로그아웃되면 폰 QR 복구는 1회만 하고 그 구매는 폰으로 돌린다(같은 시도 반복 금지, 12-06 22:30 사고). ④ buying_{주문코드}.lock·구매 직전 AGC 구매 기록 재조회(40분)·조사 링크 갱신 규칙은 PC 웹 구매에도 그대로 적용한다.
- **폰에서 한국 주소 결제 버튼이 회색인 상품도 PC 웹 확인 화면에서는 결제될 수 있다 (12-07 OR-261207-000D 小南风 335ml 재스민, 사용자 요청 시도 성공, PC 로그아웃 없었음)**: 폰이 막히면 PC 웹으로 1회 시도한다 — 상품 페이지(detail.tmall.com) → 옵션 선택 → 领券购买 → 확인 화면(buy.tmall.com)에서 고객 주소 카드 선택 · 跨境段物流 集运-海运 · 결제 통화 '人民币'(KRW 아님) · 데이터 전송 동의 체크 → 提交订单 → 캐셔(cashierea179.alipay.com)에서 '其他方式付款' → '账户余额' 라디오 → 결제 비밀번호 → 确认. 원인은 확정하지 못함(폰 앱의 주소 카드·표시 문제 추정). 단 PC 상품 페이지는 12-06 22:30 에 연달아 로그아웃된 사고가 있었으니 폰이 막힌 경우에만 열고, 로그아웃되면 폰 QR 복구 1회만 한다. 구매 기록은 같은 방식(영수증 PDF 는 trade.tmall.com/detail/orderDetail.htm 에서 저장).
- **(사용자 12-08 09:xx — 12-07 23:00 '구매는 PC 웹 우선' 규칙을 다시 바꿈) 상품 구매와 결제는 폰(앱)으로, PC 는 주소록·주문 상세·영수증·집운 동기화만**: ① **타오바오 상품 구매(옵션 선택 → 주문 확인 → 결제)와 집운 운임 결제는 전부 폰 앱으로 한다.** 지급 수단은 확인 화면에서 항상 支付宝(大陆版)로 바꿔 선택(카드(원화)·카카오페이·위챗 금지), 결제 직전 AGC 구매 기록 재조회·buying_{주문코드}.lock·phone.lock 규칙 그대로. ② **PC 는 한국 주소 카드 저장·상단 고정(폰에는 한글 입력 수단이 없음), 구매 후 주문 상세 확인·영수증 PDF, 집운 동기화·물류 화면에만 쓴다.** 고객 주소가 주소록에 없으면 PC 에서 먼저 저장한 뒤 폰으로 산다(PC 주소 추가가 슬라이더에 막히면 사용자에게 1회 요청, 풀릴 때까지 그 주문 구매는 대기). 폰 주소 목록에서는 방금 저장한 카드가 맨 위가 아닐 수 있으니 스크롤해서 이름 첫·끝 글자와 시·구를 대조해 직접 고른다. ③ 폰에서 한국 주소 결제 버튼이 회색이거나 막히면 PC 웹 확인 화면으로 1회 시도할 수 있다(12-07 OR-261207-000D 사례: 小南风 335ml 폰 막힘·PC 성공. PC 상품 페이지 로그아웃·슬라이더가 뜨면 0회 시도하고 멈춰 보고). ④ 폰은 한 번에 한 세션이므로 루틴과 부모·서브에이전트가 겹치면 phone.lock 20분 규칙에 따라 다음 회차로 넘긴다.
- **타오바오 '부분 환불'은 알리페이 장부(/alipay-balance)가 자동 반영하지 못한다 (12-08 OR-261202-0008 파손 1상자 ¥68)**: 장부는 구매 전체가 환불 성공일 때만 지출 줄을 빼 준다. 3상자 중 1상자처럼 일부만 환불되면 구매 기록 refund_status 는 그대로 두고, 환불 확정(退款成功) 직후 POST /alipay-balance/topups 로 '환불 반환: 구매 N OR-… 부분 환불 退款 번호' 줄(cny=환불 위안, krw=환불 위안×환불 원 지출과 같은 환율(보통 200))을 한 번만 넣는다. 전체 환불인 건에는 넣지 않는다(지출 줄이 자동으로 빠지므로 이중 계산됨). FIN 에는 환불 줄을 따로 −원으로 넣는다(12-08 OR-261202-0008 사례: 구매 FIN 지출은 그대로, 환불 −13,600원 줄 추가).
- **푸주 고객(OR-261203-0002, 자사몰 묶음 0002·0003·0004, 끝 0370) 답장 대기 (12-08 17:59 지연 안내 문자 발송, 사용자 승인)**: 점검은 매 회차 폰 문자 앱에서 해당 번호(끝 0370) 수신함에 1/2 답장이 있는지 읽는다(발신자·본문만, 번호 전체 출력 금지, phone.lock 규칙). **1번**이면 푸주 환불 절차(자사몰 푸주 옵션 환불 처리)+헤이티 153·154·사은품만 집운 결제·발송(푸주 제외, 폰 목록에서 그 고객 소포만 골라 결제). **2번**이면 푸주 입고까지 대기, 12-12 까지 안 들어오면 판매처 환불 후 재구매 판단. 답이 없으면 12-10 에 사용자에게 한 번 보고. 판매처(山隅食集)가 보낸 환불 확인 카드는 사용자 결정 전까지 누르지 않는다.
- **푸주 고객(OR-261203-0002) 1번 답장 처리 상태 (12-08 18:41)**: 고객이 18:21 문자로 '1번'(푸주 환불+헤이티 먼저 발송)을 골랐다. 헤이티 153·154+사은품 소포(YT7659643782844)는 12-08 18:3x 폰으로 ¥101 집운 결제 완료(받는 곳 황선빈·인천 연수구 일치) — 다음 점검에서 집운 동기화 new_paid 로 집운 기록·영수증·실측·FIN 증빙을 처리한다(pcs.i56 집운 목록이 새 UI(i.taobao.com/my_itaobao/consolidation)로 리디렉션돼 JSON 동기화가 안 될 수 있으니 안 되면 사용자께 알림). **푸주 환불은 보류**: 이 자사몰 주문(SO-261203-BWTS8A)은 결제수단이 카카오페이라 SHOP 부분 취소(portone 전용)가 안 되고, 모의 환불액도 4,900원(푸주 5,085원과 다름). 山隅食集 환불 확인 카드(¥23.74)도 사용자 결정 전까지 누르지 않는다. 고객에게는 '환불 방식은 확인 후 다시 안내' 문자를 18:41 보냈다. 점검은 이 건에서 푸주 부분 취소를 직접 실행하지 말고 사용자 결정(카카오페이 수동 부분 취소 or 계좌이체)을 기다린다.
- **푸주 고객(OR-261203-0002) 환불 계좌 답장 대기 (12-08 18:57 계좌 요청 문자 발송, 사용자 결정 '계좌이체')**: 점검은 매 회차 폰 문자 수신함(끝 0370)에서 계좌 답장이 왔는지 읽고, 오면 은행명·예금주·계좌 끝 4자리만 보고에 쓴다(전체 계좌번호는 채팅에 쓰지 말고 폰 문자 앱에서 사용자가 직접 보게 안내). 사용자가 5,085원을 이체한 뒤 알려 주면 AGC 주문 OR-261203-0002 를 판매자 귀책 취소(사유 '푸주 배송 지연 고객 합의 환불')로 처리하고, 구매 156 은 山隅食集 환불 확인 카드(¥23.74)를 PC 주문 상세에서 확인 처리해 refund_status 를 갱신한다(전체 환불이라 알리페이 장부가 자동 반영하므로 환불 반환 줄은 넣지 않는다). 위 12-08 '푸주 부분 취소는 사용자 결정 전 금지' 줄은 이 계좌이체 결정으로 대체됨. 헤이티 2건은 12-08 18:3x 에 집운 결제 완료.
- **푸주 고객(OR-261203-0002) 환불 완료 — 위 '푸주 답장 대기·계좌 답장 대기' 줄들은 종료 (12-08 밤, 사용자 계좌이체 5,085원)**: 고객이 12-08 18:21 '1번'(푸주 환불 + 헤이티 먼저 발송)으로 답했고 사용자가 5,085원을 계좌이체함. ① 자사몰은 카카오페이 결제라 PG 부분취소가 안 돼서, SHOP DB 의 SO-261203-BWTS8A items 첫 줄(푸주 PR-261128-0007:1563)에 cancelled_qty=1 만 넣어 AGC 가 푸주 줄을 취소 클레임(CANCEL_DONE)으로 읽게 했다(PG 호출 없음, refunded_amount 0·shipping_fee 19,200 그대로 — KCP 정산 대조가 어긋나지 않게; 되돌리기 backups\fuju_refund_20261208\shop_items_before.json). AGC OR-261203-0002 는 stage cancelled, claim_reason '판매자 귀책 · 푸주 배송지연 …'(블랙리스트 아님). 헤이티 0003·0004 는 그대로(푸주 운임 몫이 재분배돼 total_price 36,200원씩). ② 구매 156(山隅食集 ¥23.74): 판매처가 환불 카드만 보내서 PC 주문 상세에서 직접 退款 신청(298239601217347876, 未收到货·快递/物流一直未送到, 极速退款 미사용, 판매처 처리 기한 12-10 06:40). refund_status requested — 退款成功 이 되면 refund_status success 로 바꾼다(전체 환불이라 알리페이 장부 자동 반영, 환불 반환 줄 넣지 말 것). 소포 KY4001140811647 이 나중에 창고에 입고되면 사지 말고 사용자에게 보고(재고 처리 또는 반송 판단). ③ FIN 지출 id 796 (고객 보상·환불 5,085원, 계좌이체, ext_key AGC-OR-261203-0002-customer-refund) — 송금 계좌(개인/회사)는 사용자 확인 필요. ④ 고객에게 환불 완료 문자는 아직 안 보냄(사용자 지시 대기).
- **푸주 소포(구매 156, 跨越 KY4001140811647)는 입고돼도 반송한다 (사용자 12-08 "싹다 반송")**: 이 소포가 집운 창고에 입고되면 집운 결제 금지, 고객에게 보내지도 재고로 두지도 않는다. 판매처 山隅食集 환불(주문 3316615898053028883, 환불번호 298239601217347876)이 처리 중인지 확인하고, 소포를 창고에서 판매처로 반송 요청(집운 고객센터 문의: 해당 운송장 입고 후 取消/退回 요청 — 12-06 취둬둬는 집운이 취소 주문 상품을 자동 반송한 사례)한 뒤 보고한다. 입고되지 않은 채 환불이 성공하면 구매 156 을 환불 완료로 정리하고 끝낸다. 12-08 19:52 고객에게 환불 완료 문자 발송 끝(추가 문자 불필요).
- **집운 동기화 어댑터의 받는 사람 이름 읽기 수정 (12-09 12:00 점검 보고)**: 위 0-2절 mkDetails 가 contactInfo.split(' ')[0] 로 이름을 첫 단어까지만 읽어서, 영문 이름처럼 띄어쓰기가 있는 고객(예: 'JIN XIU')을 '받는 곳 불일치'로 잘못 판정했다(OR-261207-0002). 이름은 contactInfo 끝의 전화번호 토큰(+82…·숫자·-·*)을 떼고 남은 전체로 읽는다. 위 코드를 고쳤다. 불일치 알림이 영문 이름 고객에서 나오면 먼저 이 이름 읽기를 의심한다.
- **(사용자 12-09 13:00 — 대체 판매처 가격 조건 수정) 대체 판매처 가격은 '±20%'가 아니라 '기록 매입가와 같거나 최대 30% 싼 곳'**: 대체 판매처로 살 때 허용 가격은 기록 매입가(price_cny)의 **70%~100%**(= 동일 가격에서 −30%까지)이다. 기록 매입가보다 비싸면 사지 않고(예외: 사용자 결정) 보고하며, 70% 미만으로 너무 싸면 다른 상품·가짜·구성 다름 가능성이 있으니 구성(용량·맛·수량)과 정품 여부를 한 번 더 확인한 뒤에만 산다(확인 못 하면 사지 말고 보고). 이 범위 안에서는 가장 싼 곳을 고른다. 위 12-06 19:10 줄의 '±20%', 2차 판매처 줄의 '+20%를 넘으면 보고'는 이 조건으로 대체한다.
