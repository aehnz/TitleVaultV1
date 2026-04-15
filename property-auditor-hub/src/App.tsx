import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";
import { AuditorLayout } from "./features/auditor/components/AuditorLayout";
import { LoginPage as AuditorLoginPage } from "./features/auditor/pages/LoginPage";
import { InboxPage as AuditorInboxPage } from "./features/auditor/pages/InboxPage";
import { ReviewPage as AuditorReviewPage } from "./features/auditor/pages/ReviewPage";
import { ReportsPage as AuditorReportsPage } from "./features/auditor/pages/ReportsPage";
import { SettingsPage as AuditorSettingsPage } from "./features/auditor/pages/SettingsPage";
import { RegistrarLayout } from "./features/registrar/components/RegistrarLayout";
import { LoginPage as RegistrarLoginPage } from "./features/registrar/pages/LoginPage";
import { InboxPage as RegistrarInboxPage } from "./features/registrar/pages/InboxPage";
import { ReviewPage as RegistrarReviewPage } from "./features/registrar/pages/ReviewPage";
import { ReportsPage as RegistrarReportsPage } from "./features/registrar/pages/ReportsPage";
import { SettingsPage as RegistrarSettingsPage } from "./features/registrar/pages/SettingsPage";
import { TransparencyPage } from "./features/public/pages/TransparencyPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Landing page - portal selection */}
          <Route path="/" element={<LandingPage />} />
          
          {/* Auditor routes */}
          <Route path="/auditor/login" element={<AuditorLoginPage />} />
          <Route path="/auditor" element={<AuditorLayout />}>
            <Route path="inbox" element={<AuditorInboxPage />} />
            <Route path="review/:submissionId" element={<AuditorReviewPage />} />
            <Route path="reports" element={<AuditorReportsPage />} />
            <Route path="settings" element={<AuditorSettingsPage />} />
          </Route>

          {/* Registrar routes */}
          <Route path="/registrar/login" element={<RegistrarLoginPage />} />
          <Route path="/registrar" element={<RegistrarLayout />}>
            <Route path="inbox" element={<RegistrarInboxPage />} />
            <Route path="review/:submissionId" element={<RegistrarReviewPage />} />
            <Route path="reports" element={<RegistrarReportsPage />} />
            <Route path="settings" element={<RegistrarSettingsPage />} />
          </Route>

          {/* Public Transparency routes */}
          <Route path="/public" element={<TransparencyPage />} />
          <Route path="/public/verify" element={<TransparencyPage />} />
          <Route path="/public/parcel/:parcelId" element={<TransparencyPage />} />
          <Route path="/public/tx/:txHash" element={<TransparencyPage />} />

          {/* Catch-all */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
