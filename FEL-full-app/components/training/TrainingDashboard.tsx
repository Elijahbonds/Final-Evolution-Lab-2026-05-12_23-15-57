'use client';
// PLAT-P06 (2026-10-28): UNMOUNTED, kept on purpose. /training (the only page that mounted TrainingClientView) now
// redirects to /coach → Today, the coached athlete's one home (app/training/page.tsx). Kept so the move is reversible:
// restoring that page's previous version mounts this again. TrainingCoachDashboard was already unmounted (superseded by
// the /coach builder; lib/coach/loop-baseline.test.ts).

import React, { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ExerciseLibrary } from './library/ExerciseLibrary';
import { ProgramEditor } from './builder/ProgramEditor';
import { ClientProgramsList } from './builder/ClientProgramsList';
import { ClientSessionView } from './client-view/ClientSessionView';
import { Title } from '@/components/ui/fel/title';

export function TrainingCoachDashboard() {
  const [activeTab, setActiveTab] = useState('today');

  return (
    <div className="w-full h-full bg-gradient-to-b from-slate-900 to-slate-800 text-white p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        <Title className="mb-6">Coach Programming System</Title>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4 mb-6">
            <TabsTrigger value="today">My Workout</TabsTrigger>
            <TabsTrigger value="exercises">Exercise Library</TabsTrigger>
            <TabsTrigger value="programs">Build Program</TabsTrigger>
            <TabsTrigger value="clients">My Clients</TabsTrigger>
          </TabsList>

          <TabsContent value="today" className="space-y-4">
            <ClientSessionView />
          </TabsContent>

          <TabsContent value="exercises" className="space-y-4">
            <ExerciseLibrary />
          </TabsContent>

          <TabsContent value="programs" className="space-y-4">
            <ProgramEditor />
          </TabsContent>

          <TabsContent value="clients" className="space-y-4">
            <ClientProgramsList />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export function TrainingClientView() {
  return (
    <div className="w-full h-full bg-gradient-to-b from-slate-900 to-slate-800 text-white p-4 md:p-6">
      <ClientSessionView />
    </div>
  );
}

export function TrainingTab() {
  return <TrainingCoachDashboard />;
}
