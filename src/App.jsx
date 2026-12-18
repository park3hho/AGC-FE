import { lazy, Suspense } from 'react'

import LoadingBuddy from '@/components/LoadingBuddy'
import { Navigate, Route, Routes } from 'react-router-dom'

import AppLayout from '@/components/AppLayout'
import RequireAuth from '@/components/RequireAuth'
import { FEATURE } from '@/constants/permissions'

// 라우트 단위 코드 스플리팅 (DESIGN.md §2)
const HqMovedPage = lazy(() => import('@/pages/accounts/HqMovedPage')) // 회사 정보 → HQ (2026-10-30)
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const HomePage = lazy(() => import('@/pages/home/HomePage'))
const MorePage = lazy(() => import('@/pages/more/MorePage'))
const ProductListPage = lazy(() => import('@/pages/research/product/ProductListPage'))
const ProductNewPage = lazy(() => import('@/pages/research/product/ProductNewPage'))
const PriceListPage = lazy(() => import('@/pages/research/price/PriceListPage'))
const PriceNewPage = lazy(() => import('@/pages/research/price/PriceNewPage'))
const ProductDetailPage = lazy(() => import('@/pages/research/product/ProductDetailPage'))
const PriceDetailPage = lazy(() => import('@/pages/research/price/PriceDetailPage'))
const PricingListPage = lazy(() => import('@/pages/pricing/PricingListPage'))
const PricingPage = lazy(() => import('@/pages/pricing/PricingPage'))
const CompetitionPage = lazy(() => import('@/pages/pricing/CompetitionPage'))
const ShopPricingPage = lazy(() => import('@/pages/pricing/ShopPricingPage'))
const SalesChannelPage = lazy(() => import('@/pages/pricing/SalesChannelPage'))
const OpsPage = lazy(() => import('@/pages/ops/OpsPage'))
const SalesPage = lazy(() => import('@/pages/sales/SalesPage'))
const ShopAnalyticsPage = lazy(() => import('@/pages/sales/ShopAnalyticsPage'))
const IssueReportPage = lazy(() => import('@/pages/issues/IssueReportPage')) // 이슈 리포트 (2026-11-27)
const BlacklistPage = lazy(() => import('@/pages/blacklist/BlacklistPage')) // 블랙리스트 (2026-12-01)
const DatabasePage = lazy(() => import('@/pages/database/DatabasePage')) // 데이터베이스 (2026-12-18)
const DesignListPage = lazy(() => import('@/pages/design/DesignListPage'))
const ProductsPage = lazy(() => import('@/pages/products/ProductsPage'))
const ProductOverviewPage = lazy(() => import('@/pages/products/ProductOverviewPage'))
const DesignEditPage = lazy(() => import('@/pages/design/DesignEditPage'))
const ShippingFeePage = lazy(() => import('@/pages/pricing/ShippingFeePage'))
const ExchangeRatePage = lazy(() => import('@/pages/pricing/ExchangeRatePage'))
const AlipayBalancePage = lazy(() => import('@/pages/pricing/AlipayBalancePage'))
const MarketsPage = lazy(() => import('@/pages/markets/MarketsPage'))
const PlaybooksPage = lazy(() => import('@/pages/playbooks/PlaybooksPage'))
const ShippingAddressPage = lazy(() => import('@/pages/shipping/ShippingAddressPage'))
const OrderReceivePage = lazy(() => import('@/pages/orders/OrderReceivePage'))
const PurchaseListPage = lazy(() => import('@/pages/purchases/PurchaseListPage'))
const PurchaseFormPage = lazy(() => import('@/pages/orders/PurchaseFormPage'))
const JiyunListPage = lazy(() => import('@/pages/jiyun/JiyunListPage'))
const JiyunFormPage = lazy(() => import('@/pages/jiyun/JiyunFormPage'))
const JiyunBundlePage = lazy(() => import('@/pages/jiyun/JiyunBundlePage'))
const JiyunStockPage = lazy(() => import('@/pages/jiyun/JiyunStockPage'))
const ImportDeclPage = lazy(() => import('@/pages/importDecl/ImportDeclPage'))
const DomesticListPage = lazy(() => import('@/pages/domestic/DomesticListPage'))
const DomesticDetailPage = lazy(() => import('@/pages/domestic/DomesticDetailPage'))
const ShippingAddressFormPage = lazy(() => import('@/pages/shipping/ShippingAddressFormPage'))
const UserListPage = lazy(() => import('@/pages/admin/users/UserListPage'))
const UserNewPage = lazy(() => import('@/pages/admin/users/UserNewPage'))
const InvestDeckPage = lazy(() => import('@/pages/invest/InvestDeckPage'))

export default function App() {
  return (
    <Suspense fallback={<LoadingBuddy full />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        {/* 로그인 후 화면은 모두 공통 틀(AppLayout) 안 — DESIGN.md §4.5 */}
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/more" element={<MorePage />} />
            <Route element={<RequireAuth feature={FEATURE.RESEARCH} />}>
              <Route path="/research/products" element={<ProductListPage />} />
              <Route path="/research/products/new" element={<ProductNewPage />} />
              <Route path="/research/products/:id" element={<ProductDetailPage />} />
              <Route path="/research/prices" element={<PriceListPage />} />
              <Route path="/research/prices/new" element={<PriceNewPage />} />
              <Route path="/research/prices/:id" element={<PriceDetailPage />} />
              <Route path="/pricing" element={<PricingListPage />} />
              <Route path="/pricing/competition" element={<CompetitionPage />} />
              <Route path="/pricing/shop" element={<ShopPricingPage />} />
              <Route path="/pricing/channels" element={<SalesChannelPage />} />
              <Route path="/ops" element={<OpsPage />} />
              <Route path="/sales" element={<SalesPage />} />
              <Route path="/shop-analytics" element={<ShopAnalyticsPage />} />
              <Route path="/issues" element={<IssueReportPage />} />
              <Route path="/blacklist" element={<BlacklistPage />} />
              <Route path="/database" element={<DatabasePage />} />
              <Route path="/database/materials" element={<DatabasePage view="materials" />} />
              <Route path="/pricing/:productId" element={<PricingPage />} />
              <Route path="/design" element={<DesignListPage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/:productId" element={<ProductOverviewPage />} />
              <Route path="/design/:productId" element={<DesignEditPage />} />
              <Route path="/shipping" element={<ShippingFeePage />} />
              <Route path="/shipping/addresses" element={<ShippingAddressPage />} />
              <Route path="/orders" element={<OrderReceivePage />} />
              {/* 주문 상세 — 모바일은 따로 한 화면, 데스크탑은 이 주문을 고른 주문 접수 (2026-10-30) */}
              <Route path="/orders/:orderId" element={<OrderReceivePage />} />
              <Route path="/purchases" element={<PurchaseListPage />} />
              <Route path="/orders/:orderId/purchases/new" element={<PurchaseFormPage />} />
              <Route path="/orders/purchases/:id/edit" element={<PurchaseFormPage />} />
              <Route path="/jiyun" element={<JiyunListPage />} />
              <Route path="/jiyun/bundle" element={<JiyunBundlePage />} />
              <Route path="/jiyun/stock" element={<JiyunStockPage />} />
              <Route path="/import-declarations" element={<ImportDeclPage />} />
              <Route path="/domestic" element={<DomesticListPage />} />
              <Route path="/domestic/:id" element={<DomesticDetailPage />} />
              <Route path="/orders/:orderId/jiyun/new" element={<JiyunFormPage />} />
              <Route path="/orders/jiyun/:id/edit" element={<JiyunFormPage />} />
              <Route path="/shipping/addresses/edit" element={<ShippingAddressFormPage />} />
              <Route path="/exchange-rate" element={<ExchangeRatePage />} />
              <Route path="/alipay-balance" element={<AlipayBalancePage />} />
              <Route path="/markets" element={<MarketsPage />} />
              <Route path="/playbooks" element={<PlaybooksPage />} />
            </Route>

            <Route element={<RequireAuth feature={FEATURE.ACCOUNT_VIEW} />}>
              {/* 회사 정보 → HQ 로 옮김 (2026-10-30) — 옛 주소(/accounts/…) 전부 안내 화면 */}
              <Route path="/accounts/*" element={<HqMovedPage />} />
              <Route path="/invest" element={<InvestDeckPage />} />
            </Route>

            <Route element={<RequireAuth feature={FEATURE.USER_MANAGE} />}>
              <Route path="/admin/users" element={<UserListPage />} />
              <Route path="/admin/users/new" element={<UserNewPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
