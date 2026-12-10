# 중국 구간 동기화 (cn-sync) — 구매 후 ~ 집운 창고 입고 전

2026-12-10 사용자 승인. 타오바오 물류 화면을 구매마다 열지 않고, 결제용 탭의 **집운 목록 mtop 2번**으로 판매처 발송 전·운송 중·창고 처리 중 소포를 한꺼번에 받아 서버(`POST /ops/cn-sync`)에 넘긴다.
AI 는 응답 JSON 을 판단하지 않는다 — 서버가 소포 저장·단계·변화·알림을 처리한다 (집운 동기화 `/ops/jiyun-sync` 와 같은 방식).
`ops-check.md` 의 0-A·정식 점검 본문은 아직 이 문서로 바뀌지 않았다(부모 세션이 검증 후 교체). 규칙을 새로 정한 문서가 아니라 **수집 코드와 서버 응답 설명**이다.

## 무엇을 받나
| 장면 | 요청 | 얻는 것 |
|---|---|---|
| 待入仓 `WAIT_INBOUND` | `conso.list.query` `firstQueryScene:'WAIT_COMBINE', secondQueryScene:'WAIT_INBOUND'` (한 페이지 50개, `hasMore` 로 넘김) | 소포별 운송장(`mailNo`)·택배사(`carrierName`)·최신 이동(`latestTrackingNode`: `trackingNode` 단계 · `trackingNodeDesc` · `trackingNodeDetailDesc` · `estimatedDeliveryTime` · `normal`)·주문번호(`tradeCardVOList[].tradeOrderId`, 한 소포에 주문이 여럿일 수 있음) |
| 待发货 `WAIT_CONSIGN` | 같은 요청, `secondQueryScene:'WAIT_CONSIGN'` — 응답 키가 `tradeCardVOList` (소포 카드 아님) | 판매처가 아직 안 보낸 주문(`tradeOrderId`)·판매처 이름(`sellerNick`) |

주의: `thirdQueryScene` 은 넣지 않는다(오류). 응답 키 이름이 장면마다 다르다(`firstPackageCardVOList` · `secondPackageCardVOList` · `tradeCardVOList`).
`trackingNode` 값: `TRANSPORT`(运输中) · `DELIVERING`(派送中) · `WAREHOUSE_ACCEPT`(已收货待安检) · `WAREHOUSE_PROCESS`(已安检待入库). 노드가 없으면(`latestTrackingNode` 없음) 아직 택배사가 안 가져간 소포.

## 수집 코드 (결제용 PC 탭 · ediopur01 로그인 상태, REPL)
```js
const AK = (await fs.readFile('C:/Users/iwill/.agc/api_key','utf8')).trim();
const CNSYNC = async (b) => (await fetch('http://127.0.0.1:8000/ops/cn-sync',{method:'POST',headers:{'X-API-Key':AK,'Content-Type':'application/json'},body:JSON.stringify(b)})).json();
const RISK = /FAIL_SYS_USER_VALIDATE|RGV587|ILLEGAL_ACCESS|被挤爆|_____tmd_____|punish|x5secdata/i;   // 접속 이상 응답 — 보이면 즉시 중단·재시도 금지
async function cnCollect(tab) {
  const call = (d) => tab.evaluate(async (d) => { try { const r = await window.lib.mtop.request({api:'mtop.alibaba.ovs.base.logstics.conso.list.query', v:'1.0', type:'GET', dataType:'json', data:Object.assign({siteCode:'KR',clientType:'TAOBAO_PC',channel:1,pageNo:1,pageSize:50}, d)}); return {ok:true, data:r.data, ret:r.ret}; } catch(e){ return {ok:false, err: JSON.stringify(e).slice(0,300)} } }, d);
  const stopIf = (r) => { if (!r.ok || RISK.test(JSON.stringify(r.ret||r.err||''))) throw new Error('접속 이상/호출 실패 — 중단: ' + JSON.stringify(r.ret||r.err).slice(0,120)); };
  const inbound = [], consign = [];
  for (let p=1; p<=6; p++) {
    const r = await call({firstQueryScene:'WAIT_COMBINE', secondQueryScene:'WAIT_INBOUND', pageNo:p}); stopIf(r);
    for (const c of (r.data.firstPackageCardVOList||r.data.secondPackageCardVOList||[])) { const n=c.latestTrackingNode||{}; inbound.push({trade_ids:(c.tradeCardVOList||[]).map(t=>String(t.tradeOrderId)), mail_no:c.mailNo, courier:c.carrierName, node:n.trackingNode, desc:n.trackingNodeDesc, detail:n.trackingNodeDetailDesc, eta:n.estimatedDeliveryTime, normal:n.normal, dereliction:c.dereliction}); }
    if (!r.data.hasMore) break; await sleep(6000 + Math.random()*4000);
  }
  await sleep(6000 + Math.random()*4000);
  for (let p=1; p<=6; p++) {
    const r = await call({firstQueryScene:'WAIT_COMBINE', secondQueryScene:'WAIT_CONSIGN', pageNo:p}); stopIf(r);
    for (const t of (r.data.tradeCardVOList||[])) consign.push({trade_id:String(t.tradeOrderId), seller:t.sellerNick});
    if (!r.data.hasMore) break; await sleep(6000 + Math.random()*4000);
  }
  return {inbound, consign};
}
const jtab = await openTab('https://i.taobao.com/my_itaobao/consolidation?firstTab=WAIT_COMBINE'); await sleep(5000);   // 맨 위 닉네임이 ediopur01 이어야 함
const col = await cnCollect(jtab);                       // 접속 이상이면 여기서 throw → 그 회차 동기화 중단·재시도 금지·1회 보고
const r = await CNSYNC({taken_at:new Date().toISOString(), ...col});
const {alert_keys, unmatched, ...sum} = r; console.log(JSON.stringify(sum), 'unmatched', unmatched.length);
```
호출은 한 회차에 목록 2~3번(待入仓 1~2페이지 + 待发货 1페이지), 사이 6~10초. 고객·기사 정보는 콘솔에 찍지 않는다.

## 서버 응답(숫자만)
`seen_inbound · seen_consign`(받은 카드 수) · `matched`(주문번호로 구매에 붙은 수) · `unmatched`(구매가 없는 주문번호) · `new_parcels` · `changed`(최신 문구·단계가 바뀐 구매 수) · `shipped_now`(판매처 미발송→발송 전이) · `multi_purchases`/`single_purchases` · `skipped_closed`(입고·취소·문제 상태라 건드리지 않음) · `seller_unshipped` · `seller_late`(48시간 넘게 미발송) · `alerts_created` · `not_seen_active`(발송 전·운송 중인데 이번 두 목록에 없는 구매 — 이미 창고에 들어와 입고 처리를 기다리는 것일 수 있음, 테스트·환불 완료 제외).

## 서버가 하는 일
- **소포 저장:** 소포가 여러 개인 구매(기존 `purchase_package` 기록이 있음 · 이번에 2개 이상 · `package_count` ≥ 2)는 소포별로 `purchase_package` 에 저장(운송장·택배사·최신 문구 원문·단계·예상 도착·처음/마지막 본 시각·변한 시각). 소포 1개 구매는 `purchase_package` 를 만들지 않고 구매 칸(`cn_stage`·`cn_eta`·`cn_last_text`·`cn_last_changed_at`)에만 저장한다. 이유: 소포 기록이 하나라도 있으면 창고 입고가 '소포 전부 입고'일 때만 되는 기존 규칙(`package_service.gate`) 때문에 지금 입고 처리 흐름이 막힌다.
- **구매 칸:** `cn_tracking_no`·`cn_courier` 는 비어 있을 때만 채움. `package_count` 는 기존 값과 알려진 소포 수 중 큰 값. 최신 문구는 가장 덜 온 소포(이상이 있으면 그것) 기준.
- **상태:** 판매처 발송(待发货 → 소포 등장) 시 `cn_status ordered → shipped`, `shipped_at` 은 처음 본 시각. `arrived`(창고 입고)로는 절대 안 바꾼다.
- **단계 `cn_stage`:** `SELLER_NOT_SHIPPED` · `NO_TRACE`(택배사 수거 전) · `IN_TRANSIT` · `NEAR_WAREHOUSE`(派送中) · `WAREHOUSE_ACCEPT` · `WAREHOUSE_PROCESS`(已安检待入库) · `ABNORMAL`(normal=false 또는 拒收·退回·破损·取消订单 등 문구).
- **알림(key 한 번만, 이미 있으면 다시 안 만듦):** `cn_shipped`(판매처 새 발송) · `cn_near`(WAREHOUSE_PROCESS 로 막 바뀜) · `cn_abnormal` · `cn_seller_late`(구매 후 48시간 넘게 미발송) · `cn_stalled`(72시간 이상 문구 변화 없음). source `auto:cn_sync`.
- **개인정보:** 최신 문구 원문에 택배 기사 이름·전화가 있을 수 있어 DB(`cn_last_text`·`purchase_package.last_text`)에 원문 그대로 저장한다(사용자 12-10 지시). 채팅·로그·응답·커밋에는 쓰지 않는다.