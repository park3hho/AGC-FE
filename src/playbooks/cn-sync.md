# 중국 구간 동기화 (cn-sync) — 구매 후 ~ 집운 창고 입고 전

2026-12-10 사용자 승인. 타오바오 물류 화면을 구매마다 열지 않고, 결제용 탭의 **집운 목록 mtop 2번**으로 판매처 발송 전·운송 중·창고 처리 중 소포를 한꺼번에 받아 서버(`POST /ops/cn-sync`)에 넘긴다.
AI 는 응답 JSON 을 판단하지 않는다 — 서버가 소포 저장·단계·변화·알림을 처리한다 (집운 동기화 `/ops/jiyun-sync` 와 같은 방식).
`ops-check.md` 의 0-A·정식 점검 본문은 아직 이 문서로 바뀌지 않았다(부모 세션이 검증 후 교체). 규칙을 새로 정한 문서가 아니라 **수집 코드와 서버 응답 설명**이다.

## 무엇을 받나
| 장면 | 요청 | 얻는 것 |
|---|---|---|
| 待入仓 `WAIT_INBOUND` | `conso.list.query` `firstQueryScene:'WAIT_COMBINE', secondQueryScene:'WAIT_INBOUND'` (한 페이지 50개, `hasMore` 로 넘김) | 소포별 운송장(`mailNo`)·택배사(`carrierName`)·최신 이동(`latestTrackingNode`: `trackingNode` 단계 · `trackingNodeDesc` · `trackingNodeDetailDesc` · `estimatedDeliveryTime` · `normal`)·주문번호(`tradeCardVOList[].tradeOrderId`, 한 소포에 주문이 여럿일 수 있음) |
| 待发货 `WAIT_CONSIGN` | 같은 요청, `secondQueryScene:'WAIT_CONSIGN'` — 응답 키가 `tradeCardVOList` (소포 카드 아님) | 판매처가 아직 안 보낸 주문(`tradeOrderId`)·판매처 이름(`sellerNick`) |

| 已入仓待集运 `WAIT_COMBINE` (12-10 추가) | 같은 요청, `secondQueryScene:'WAIT_COMBINE', thirdQueryScene:'TMALL_CONSO_OCEAN_4PL'` (이 장면만 thirdQueryScene 이 **필요**, 없으면 `B_obl_PARAM_ILLEGAL` — 접속 이상 아님) | **창고에 이미 들어왔고 집운 운임을 아직 안 낸 소포**: 운송장(`mailNo`)·택배사·무게·주문번호(`tradeCardVOList[].tradeOrderId`, 상품 연결 없는 소포는 비어 있을 수 있음). 이 목록에 나오면 = 창고 입고 확인. 입고 시각·최신 이동은 없음 |

주의: 待入仓·待发货 에는 `thirdQueryScene` 을 넣지 않는다(오류). 응답 키 이름이 장면마다 다르다(`firstPackageCardVOList` · `secondPackageCardVOList` · `tradeCardVOList`).
`trackingNode` 값: `TRANSPORT`(运输中) · `DELIVERING`(派送中) · `WAREHOUSE_ACCEPT`(已收货待安检) · `WAREHOUSE_PROCESS`(已安检待入库). 노드가 없으면(`latestTrackingNode` 없음) 아직 택배사가 안 가져간 소포.

## 수집 코드 (결제용 PC 탭 · ediopur01 로그인 상태, REPL)
```js
const AK = (await fs.readFile('C:/Users/iwill/.agc/api_key','utf8')).trim();
const POST = async (path, b) => (await fetch('http://127.0.0.1:8000/ops/'+path,{method:'POST',headers:{'X-API-Key':AK,'Content-Type':'application/json'},body:JSON.stringify(b)})).json();
const RISK = /FAIL_SYS_USER_VALIDATE|RGV587|ILLEGAL_ACCESS|被挤爆|_____tmd_____|punish|x5secdata|访问异常|滑块/i;   // 접속 이상 응답 — 보이면 즉시 중단·재시도 금지
const health = [];   // 호출마다 한 줄 → 서버 taobao_health (접속 이상이 하루 몇 번 나왔는지 센다)
async function cnCollect(tab) {
  const call = async (kind, d) => { const t0 = Date.now(); const r = await tab.evaluate(async (d) => { try { const r = await window.lib.mtop.request({api:'mtop.alibaba.ovs.base.logstics.conso.list.query', v:'1.0', type:'GET', dataType:'json', data:Object.assign({siteCode:'KR',clientType:'TAOBAO_PC',channel:1,pageNo:1,pageSize:50}, d)}); return {ok:true, data:r.data, ret:r.ret}; } catch(e){ return {ok:false, err: JSON.stringify(e).slice(0,300)} } }, d);
    const ret = JSON.stringify(r.ret||r.err||'').slice(0,80); health.push({kind, ok:r.ok, ret, ms:Date.now()-t0}); return r; };
  const stopIf = (r) => { if (!r.ok || RISK.test(JSON.stringify(r.ret||r.err||''))) throw new Error('접속 이상/호출 실패 — 중단: ' + JSON.stringify(r.ret||r.err).slice(0,120)); };
  const inbound = [], consign = [], warehoused = [];
  for (let p=1; p<=6; p++) {
    const r = await call('cn_inbound', {firstQueryScene:'WAIT_COMBINE', secondQueryScene:'WAIT_INBOUND', pageNo:p}); stopIf(r);
    const list = r.data.firstPackageCardVOList||r.data.secondPackageCardVOList||[]; health[health.length-1].count = list.length;
    for (const c of list) { const n=c.latestTrackingNode||{}; inbound.push({trade_ids:(c.tradeCardVOList||[]).map(t=>String(t.tradeOrderId)), mail_no:c.mailNo, courier:c.carrierName, node:n.trackingNode, desc:n.trackingNodeDesc, detail:n.trackingNodeDetailDesc, eta:n.estimatedDeliveryTime, normal:n.normal, dereliction:c.dereliction}); }
    if (!r.data.hasMore) break; await sleep(6000 + Math.random()*4000);
  }
  await sleep(6000 + Math.random()*4000);
  for (let p=1; p<=6; p++) {
    const r = await call('cn_consign', {firstQueryScene:'WAIT_COMBINE', secondQueryScene:'WAIT_CONSIGN', pageNo:p}); stopIf(r);
    health[health.length-1].count = (r.data.tradeCardVOList||[]).length;
    for (const t of (r.data.tradeCardVOList||[])) consign.push({trade_id:String(t.tradeOrderId), seller:t.sellerNick});
    if (!r.data.hasMore) break; await sleep(6000 + Math.random()*4000);
  }
  await sleep(6000 + Math.random()*4000);
  for (let p=1; p<=3; p++) {   // 已入仓待集运 — 창고 입고 확인(2시간 사이에 待入仓에서 빠진 소포). 집운 운임을 **내기 전에** 받아야 한다(결제하면 이 목록에서 사라짐)
    const r = await call('cn_warehoused', {firstQueryScene:'WAIT_COMBINE', secondQueryScene:'WAIT_COMBINE', thirdQueryScene:'TMALL_CONSO_OCEAN_4PL', pageNo:p}); stopIf(r);
    const list = r.data.firstPackageCardVOList||[]; health[health.length-1].count = list.length;
    for (const c of list) warehoused.push({trade_ids:(c.tradeCardVOList||[]).map(t=>String(t.tradeOrderId)), mail_no:c.mailNo, courier:c.carrierName, weight:c.weight});
    if (!r.data.hasMore) break; await sleep(6000 + Math.random()*4000);
  }
  return {inbound, consign, warehoused};
}
const jtab = await openTab('https://i.taobao.com/my_itaobao/consolidation?firstTab=WAIT_COMBINE'); await sleep(5000);   // 맨 위 닉네임이 ediopur01 이어야 함
let col; try { col = await cnCollect(jtab); } catch (e) { await POST('taobao-health', {rows: health, source:'routine'}); throw e; }   // 접속 이상이면 기록만 남기고 중단·재시도 금지·1회 보고
const r = await POST('cn-sync', {taken_at:new Date().toISOString(), ...col, health});
const {alert_keys, unmatched, ...sum} = r; console.log(JSON.stringify(sum), 'unmatched', unmatched.length);
```
호출은 한 회차에 목록 3~4번(待入仓 1~2페이지 + 待发货 1페이지 + 已入仓待集运 1페이지), 사이 6~10초. 고객·기사 정보는 콘솔에 찍지 않는다.

## 서버 응답(숫자만)
`seen_inbound · seen_consign`(받은 카드 수) · `matched`(주문번호로 구매에 붙은 수) · `unmatched`(구매가 없는 주문번호) · `new_parcels` · `changed`(최신 문구·단계가 바뀐 구매 수) · `shipped_now`(판매처 미발송→발송 전이) · `multi_purchases`/`single_purchases` · `skipped_closed`(입고·취소·문제 상태라 건드리지 않음) · `seller_unshipped` · `seller_late`(48시간 넘게 미발송) · `alerts_created` · `not_seen_active`(발송 전·운송 중인데 이번 두 목록에 없는 구매 — 이미 창고에 들어와 입고 처리를 기다리는 것일 수 있음, 테스트·환불 완료 제외).

## 서버가 하는 일
- **소포 저장:** 소포가 여러 개인 구매(기존 `purchase_package` 기록이 있음 · 이번에 2개 이상 · `package_count` ≥ 2)는 소포별로 `purchase_package` 에 저장(운송장·택배사·최신 문구 원문·단계·예상 도착·처음/마지막 본 시각·변한 시각). 소포 1개 구매는 `purchase_package` 를 만들지 않고 구매 칸(`cn_stage`·`cn_eta`·`cn_last_text`·`cn_last_changed_at`)에만 저장한다. 이유: 소포 기록이 하나라도 있으면 창고 입고가 '소포 전부 입고'일 때만 되는 기존 규칙(`package_service.gate`) 때문에 지금 입고 처리 흐름이 막힌다.
- **구매 칸:** `cn_tracking_no`·`cn_courier` 는 비어 있을 때만 채움. `package_count` 는 기존 값과 알려진 소포 수 중 큰 값. 최신 문구는 가장 덜 온 소포(이상이 있으면 그것) 기준.
- **상태:** 판매처 발송(待发货 → 소포 등장) 시 `cn_status ordered → shipped`, `shipped_at` 은 처음 본 시각. `arrived`(창고 입고)로는 절대 안 바꾼다.
- **단계 `cn_stage`:** `SELLER_NOT_SHIPPED` · `NO_TRACE`(택배사 수거 전) · `IN_TRANSIT` · `NEAR_WAREHOUSE`(派送中) · `WAREHOUSE_ACCEPT` · `WAREHOUSE_PROCESS`(已安检待入库) · `ABNORMAL`(normal=false 또는 拒收·退回·破损·取消订单 등 문구).
- **알림(key 한 번만, 이미 있으면 다시 안 만듦):** `cn_shipped`(판매처 새 발송) · `cn_near`(WAREHOUSE_PROCESS 로 막 바뀜) · `cn_abnormal` · `cn_seller_late`(구매 후 48시간 넘게 미발송) · `cn_stalled`(72시간 이상 문구 변화 없음). source `auto:cn_sync`.
- **개인정보:** 최신 문구 원문에 택배 기사 이름·전화가 있을 수 있어 DB(`cn_last_text`·`purchase_package.last_text`)에 원문 그대로 저장한다(사용자 12-10 지시). 채팅·로그·응답·커밋에는 쓰지 않는다.

## 호출·경고 기록 (taobao_health, 2026-12-10)
사용자 12-10: "너무 자주 호출하지 말라는 신호이니 얼마나 나왔는지 세야 한다". 타오바오를 부른 횟수와 접속 이상(상태이상) 문구가 몇 번 나왔는지 서버가 센다 — **규칙이 아니라 기록**이다.
- **저장:** 위 수집 코드가 호출마다 `{kind, ok, ret(앞 80자), count, ms}` 를 모아 `cn-sync`(또는 `jiyun-sync`)의 `health` 필드로 함께 보낸다. 접속 이상으로 중단되면 `POST /ops/taobao-health {rows, source}` 로 기록만 따로 보낸다. `health` 를 안 보내도 동기화는 그대로 동작한다.
- **kind:** `jiyun_list`·`jiyun_detail`(집운 후 동기화 어댑터) · `cn_header`·`cn_inbound`·`cn_consign`(이 문서) · `page_open`(물류 화면 `pc-trade-logistics` 열기) · `warning`(PC·폰에서 `访问异常`·슬라이더·검증 화면을 만났을 때).
- **jiyun-sync 어댑터:** `ops-check.md` 0-2절 코드는 2단계 문서 교체 때 같은 방식으로 `health` 를 모은다(`conso.list.query`=`jiyun_list`, `conso.order.detail.get`=`jiyun_detail`).
- **화면 열기·경고 한 줄 기록 예:** `await POST('taobao-health', {rows:[{kind:'page_open', ok:true, count:1}], source:'routine'})`, `await POST('taobao-health', {rows:[{kind:'warning', ok:false, ret:'访问异常 물류 화면 17번째', note:'PC'}], source:'routine'})`.
- **서버 판정:** 접속 이상 문구(`FAIL_SYS_USER_VALIDATE`·`RGV587`·`FAIL_SYS_ILLEGAL_ACCESS`·`被挤爆啦`·`punish`·`访问异常`·`滑块`·`x5secdata`·`验证`)가 응답 ret·note 에 있으면 risk 로 센다. 최근 24시간 risk ≥ 3회, 또는 수집(목록·헤더) 연속 2회 실패면 알림 `taobao_risk`(같은 날 1건).
- **보기:** `GET /ops/taobao-health/summary?hours=24` — 종류별 호출·실패·접속 이상 수, 시간대별(KST) 막대용 배열, 마지막 접속 이상 시각, 직전 24시간 대비, 한 줄 요약(`line`: '타오바오 상태: 24시간 호출 N · 접속 이상 N').

## 창고 입고 확인 (已入仓待集运, 2026-12-10 21시 입고 6건 누락 수정)
- **원인:** cn-sync 가 待入仓·待发货 만 읽어서, 2시간 사이 소포가 창고에 들어와 待入仓에서 빠지면(已入仓待集运 로 이동) 서버가 입고를 몰랐다. 그래서 점검이 물류 화면을 열어 입고를 손으로 기록했다(21시 6건). OR-261208-000D 는 상자가 2개였는데 두 번째 상자가 상품 연결 없이 따로 떠서 소포 누락도 났다.
- **서버 처리(`warehoused` 필드):** (a) 주문번호로 구매를 찾고, 없으면 운송장(`mailNo`)으로 구매·소포를 찾는다. (b) 소포 1개 구매는 `cn_status=arrived`(기존 구매 수정 로직: 이벤트·접수/처리 전환·묶음 재계산·매입가 비교 그대로)·`cn_stage=ARRIVED`. 소포 여러 개 구매는 `purchase_package` 를 `arrived` 로 기록하고 기존 `gate` 가 '전부 입고'일 때만 구매를 입고로 올린다(`returned` 소포는 제외). 같은 구매의 다른 소포가 아직 待入仓이면 소포별로 저장해 일부만 입고로 두므로 집운 결제 안내가 첫 소포만으로 켜지지 않는다. (c) 구매에 안 붙는 소포는 알림 `cn_unmatched_parcel`(운송장당 1번)에 후보 구매(운송장 미등록·소포 수 부족)를 적어 알린다 — 그 구매에 `POST /taobao-purchases/{id}/packages` 로 소포를 추가하면 다음 동기화부터 붙는다. (d) 알림 `cn_arrived`(입고 확인). 응답: `seen_warehoused · arrived_now · arrived_parcels · warehoused_partial · warehoused_already · orphan_parcels · matched_by_mail`.
- **순서 주의:** cn-sync 는 집운 운임을 내기 **전에** 돌린다(운임을 내면 소포가 已入仓待集运 에서 사라져 입고 확인을 놓친다).
