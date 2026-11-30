import { useState, useEffect } from "react"
import { Outlet, useLocation } from "react-router-dom"
import AdminSidebar from "./AdminSidebar"
import AdminNavbar from "./AdminNavbar"
import { API_BASE_URL } from "@food/api/config"
import { registerWebPushForCurrentModule } from "@food/utils/firebaseMessaging"
const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}


export default function AdminLayout() {
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Close mobile sidebar drawer automatically on route change
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  // Get initial collapsed state from localStorage to set initial margin
  useEffect(() => {
    try {
      const saved = localStorage.getItem('admin_sidebar_state')
      if (saved !== null) {
        const state = JSON.parse(saved)
        if (state && typeof state.isCollapsed !== 'undefined') {
          setIsSidebarCollapsed(state.isCollapsed)
        }
      }
    } catch (e) {
      debugError('Error loading sidebar collapsed state:', e)
    }
    registerWebPushForCurrentModule("/admin").catch((e) => {
      debugWarn("Admin FCM registration failed:", e)
    })
  }, [])

  const handleCollapseChange = (collapsed) => {
    setIsSidebarCollapsed(collapsed)
  }

  return (
    <div className="admin-shell h-dvh lg:h-screen bg-neutral-200 flex overflow-hidden">
      <style>{`
        @media (max-width: 767px) {
          /* Prevent horizontal page overflow on phone screens */
          .admin-shell,
          .admin-shell main {
            max-width: 100vw !important;
            overflow-x: hidden !important;
          }

          /* Scale oversized desktop card/container padding on phone screens */
          .admin-shell main .p-8 {
            padding: 1rem !important;
          }
          .admin-shell main .p-6 {
            padding: 1rem !important;
          }
          .admin-shell main .px-8,
          .admin-shell main .px-6:not(th):not(td) {
            padding-left: 1rem !important;
            padding-right: 1rem !important;
          }
          .admin-shell main .py-8,
          .admin-shell main .py-6:not(th):not(td) {
            padding-top: 1rem !important;
            padding-bottom: 1rem !important;
          }

          /* Responsive typography for page headers on phone */
          .admin-shell main h1.text-2xl,
          .admin-shell main h1.text-3xl {
            font-size: 1.25rem !important;
            line-height: 1.75rem !important;
          }
          .admin-shell main h2.text-2xl {
            font-size: 1.15rem !important;
            line-height: 1.6rem !important;
          }

          /* Wrap action/search/export toolbars across all admin pages on phone */
          .admin-shell main .flex.items-center.gap-3:not(td *):not(th *),
          .admin-shell main .flex.items-center.gap-4:not(td *):not(th *),
          .admin-shell main .flex.items-center.justify-between:not(td *):not(th *) {
            flex-wrap: wrap !important;
          }

          /* Prevent hardcoded min-widths & fixed widths on search/filter boxes from overflowing phone viewports */
          .admin-shell main div:not(.overflow-x-auto):not(table *)[class*="min-w-["],
          .admin-shell main input[class*="min-w-["],
          .admin-shell main select[class*="min-w-["],
          .admin-shell main button[class*="min-w-["] {
            min-width: 0 !important;
            max-width: 100% !important;
          }

          /* Make search input wrappers in page toolbars full width on phone */
          .admin-shell main .relative.flex-1[class*="min-w-["],
          .admin-shell main .relative[class*="min-w-[2"],
          .admin-shell main .relative[class*="min-w-[3"],
          .admin-shell main input.sm\\:w-80,
          .admin-shell main input.w-80,
          .admin-shell main input.w-72,
          .admin-shell main input.w-64 {
            width: 100% !important;
            min-width: 100% !important;
            flex: 1 1 100% !important;
          }

          /* Smooth touch horizontal scrolling and compact cell spacing for all admin tables */
          .admin-shell main .overflow-x-auto {
            -webkit-overflow-scrolling: touch;
            overscroll-behavior-x: contain;
            max-width: 100% !important;
          }
          .admin-shell main table th.px-6,
          .admin-shell main table td.px-6 {
            padding-left: 0.75rem !important;
            padding-right: 0.75rem !important;
          }
          .admin-shell main table th.py-4,
          .admin-shell main table td.py-4 {
            padding-top: 0.625rem !important;
            padding-bottom: 0.625rem !important;
          }

          /* Stack 2/3/4-column form and filter grids inside modals and cards when they contain form controls */
          .admin-shell main form .grid-cols-2,
          .admin-shell main form .grid-cols-3,
          .admin-shell main form .grid-cols-4,
          .admin-shell main .fixed .grid-cols-2:has(input, select, textarea) {
            grid-template-columns: minmax(0, 1fr) !important;
          }

          /* Keep inline modals / dialogs comfortable on phone screens */
          .admin-shell main .fixed.inset-0 > div[class*="max-w-"] {
            width: 100% !important;
            max-width: calc(100vw - 1.25rem) !important;
            max-height: 90dvh !important;
          }
        }
      `}</style>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-gray-900/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <AdminSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onCollapseChange={handleCollapseChange}
      />

      {/* Main Content Area */}
      <div className={`
        flex-1 flex min-h-0 flex-col transition-all duration-300 ease-in-out min-w-0
        ${isSidebarCollapsed ? 'lg:ml-20' : 'lg:ml-80'}
      `}>
        {/* Top Navbar */}
        <AdminNavbar onMenuClick={() => setSidebarOpen(!sidebarOpen)} />

        {/* Backend disconnected banner */}
        {!API_BASE_URL && (
          <div className="w-full bg-amber-100 border-b border-amber-300 px-4 py-2 text-center text-sm text-amber-900">
            Backend disconnected. Data is not live.
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 min-h-0 w-full max-w-full overflow-x-hidden overflow-y-auto bg-neutral-100">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

