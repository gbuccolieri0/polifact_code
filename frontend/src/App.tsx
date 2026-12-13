import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { MobileFrame } from './components/MobileFrame';
import {
  QaResultPage,
  VerificationResultPage,
  VerifyHomePage,
  VerifyLoadingPage,
} from './pages/VerifyPages';
import { TopicDossierPage } from './pages/TopicDossierPage';
import { PoliticianDetailPage, PoliticiansListPage } from './pages/PoliticiansPages';
import { GovernmentComparePage, GovernmentDetailPage } from './pages/GovernmentsPages';
import { CompassPage, ProfilePage } from './pages/CompassAndProfilePages';

const AppRouter: React.FC = () => {
  const { activeTab, verificaView, politiciView, governiView } = useApp();

  if (activeTab === 'profilo') return <ProfilePage />;

  if (activeTab === 'verifica') {
    if (verificaView === 'loading') return <VerifyLoadingPage />;
    if (verificaView === 'result') return <VerificationResultPage />;
    if (verificaView === 'qa') return <QaResultPage />;
    if (verificaView === 'topic') return <TopicDossierPage />;
    return <VerifyHomePage />;
  }

  if (activeTab === 'politici') {
    return politiciView === 'detail' ? <PoliticianDetailPage /> : <PoliticiansListPage />;
  }

  if (activeTab === 'governi') {
    return governiView === 'compare' ? <GovernmentComparePage /> : <GovernmentDetailPage />;
  }

  return <CompassPage />;
};

export default function App() {
  return (
    <AppProvider>
      <MobileFrame>
        <AppRouter />
      </MobileFrame>
    </AppProvider>
  );
}
