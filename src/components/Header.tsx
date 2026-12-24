import React from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { CabecalhoPadrao } from './CabecalhoPadrao';
import { useAcesso } from './AcessoGate';

interface HeaderProps {
  currentTab: 'legislacao' | 'chat' | 'novidades' | 'knowledge' | 'simulators' | 'calendar' | 'legal';
  onSelectTab: (tab: 'legislacao' | 'chat' | 'novidades' | 'knowledge' | 'simulators' | 'calendar' | 'legal') => void;
  onNewConsultation: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  onNewConsultation,
}) => {
  const { usuario, empresas, empresaAtiva, escolherEmpresa, sair } = useAcesso();
  return (
    <header className="bg-[#0f2444] border-b border-[#1b3d6f] sticky top-0 z-40 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-end py-1 border-b border-[#1b3d6f]">
      {/* Bloco padrão Murade: Usuário | Empresa | Licença | Sair */}
      <div className="flex items-center gap-2 shrink-0">
        <CabecalhoPadrao
          urlGerenciarLicenca="https://murade-dp.onrender.com"
          usuario={usuario}
          empresaNome={null}
          esconderEmpresa
          empresaCnpj={empresaAtiva?.cnpj || null}
          buscarLicenca={async (cnpj) => {
            const r = await fetch(`/api/licenca?cnpj=${encodeURIComponent(cnpj)}`, { credentials: 'include' });
            const d = r.ok ? await r.json() : null;
            return d && d.licenca ? d.licenca : null;
          }}
          onSair={() => void sair()}
        />
      </div>
        </div>
        <div className="flex items-center justify-between gap-4 sm:gap-8 xl:gap-5 2xl:gap-8 h-16">
          {/* Zone 1: Single text element wordmark with brand emblem */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onSelectTab('legislacao')}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
              title="Ir para o Portal de Legislação Oficial"
            >
              <img
                src="/simbolo-rumvex.png?v=1"
                alt="Rumvex"
                width={256}
                height={256}
                className="w-9 h-9"
              />
              <span className="text-base sm:text-lg font-bold tracking-tight text-white group-hover:text-blue-200 transition-colors whitespace-nowrap">
                Rumvex <span className="font-semibold text-[#38BDF8]">Agente IA</span>
              </span>
            </button>
          </div>

          {/* Zone 2: Concise single-line text navigation links */}
          <nav className="hidden xl:flex items-center gap-3 2xl:gap-5 text-sm font-medium text-slate-300">
            <button
              onClick={() => onSelectTab('legislacao')}
              className={`transition-colors whitespace-nowrap py-1 cursor-pointer flex items-center gap-1.5 ${
                currentTab === 'legislacao'
                  ? 'text-white font-semibold border-b-2 border-blue-400'
                  : 'hover:text-white'
              }`}
            >
              <span className="text-amber-400 text-xs">🏛️</span>
              <span>Legislação Oficial</span>
            </button>
            <button
              onClick={() => onSelectTab('chat')}
              className={`transition-colors whitespace-nowrap py-1 cursor-pointer ${
                currentTab === 'chat'
                  ? 'text-white font-semibold border-b-2 border-blue-400'
                  : 'hover:text-white'
              }`}
            >
              Consultor IA
            </button>
            <button
              onClick={() => onSelectTab('novidades')}
              className={`transition-colors whitespace-nowrap py-1 cursor-pointer ${
                currentTab === 'novidades'
                  ? 'text-white font-semibold border-b-2 border-blue-400'
                  : 'hover:text-white'
              }`}
            >
              Novidades
            </button>
            <button
              onClick={() => onSelectTab('knowledge')}
              className={`transition-colors whitespace-nowrap py-1 cursor-pointer ${
                currentTab === 'knowledge'
                  ? 'text-white font-semibold border-b-2 border-blue-400'
                  : 'hover:text-white'
              }`}
            >
              Base de Conhecimento
            </button>
            <button
              onClick={() => onSelectTab('simulators')}
              className={`transition-colors whitespace-nowrap py-1 cursor-pointer ${
                currentTab === 'simulators'
                  ? 'text-white font-semibold border-b-2 border-blue-400'
                  : 'hover:text-white'
              }`}
            >
              Simuladores Fiscais
            </button>
            <button
              onClick={() => onSelectTab('calendar')}
              className={`transition-colors whitespace-nowrap py-1 cursor-pointer ${
                currentTab === 'calendar'
                  ? 'text-white font-semibold border-b-2 border-blue-400'
                  : 'hover:text-white'
              }`}
            >
              Prazos & eSocial
            </button>
            <button
              onClick={() => onSelectTab('legal')}
              className={`transition-colors whitespace-nowrap py-1 cursor-pointer ${
                currentTab === 'legal'
                  ? 'text-white font-semibold border-b-2 border-blue-400'
                  : 'hover:text-white'
              }`}
            >
              Aviso Legal
            </button>
          </nav>

          {/* Zone 3: Exactly 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onNewConsultation}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 active:scale-98 transition-all cursor-pointer whitespace-nowrap shadow-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Nova Consulta</span>
            </button>
          </div>
        </div>

        {/* Mobile secondary navigation strip */}
        <div className="xl:hidden flex items-center gap-4 py-2 border-t border-[#1b3d6f] overflow-x-auto text-xs font-medium text-slate-300 no-scrollbar">
          <button
            onClick={() => onSelectTab('legislacao')}
            className={`whitespace-nowrap pb-1 ${currentTab === 'legislacao' ? 'text-white font-bold border-b-2 border-blue-400' : ''}`}
          >
            🏛️ Legislação
          </button>
          <button
            onClick={() => onSelectTab('chat')}
            className={`whitespace-nowrap pb-1 ${currentTab === 'chat' ? 'text-white font-bold border-b-2 border-blue-400' : ''}`}
          >
            Consultor
          </button>
          <button
            onClick={() => onSelectTab('novidades')}
            className={`whitespace-nowrap pb-1 ${currentTab === 'novidades' ? 'text-white font-bold border-b-2 border-blue-400' : ''}`}
          >
            Novidades
          </button>
          <button
            onClick={() => onSelectTab('knowledge')}
            className={`whitespace-nowrap pb-1 ${currentTab === 'knowledge' ? 'text-white font-bold border-b-2 border-blue-400' : ''}`}
          >
            Base Conhecimento
          </button>
          <button
            onClick={() => onSelectTab('simulators')}
            className={`whitespace-nowrap pb-1 ${currentTab === 'simulators' ? 'text-white font-bold border-b-2 border-blue-400' : ''}`}
          >
            Simuladores
          </button>
          <button
            onClick={() => onSelectTab('calendar')}
            className={`whitespace-nowrap pb-1 ${currentTab === 'calendar' ? 'text-white font-bold border-b-2 border-blue-400' : ''}`}
          >
            Prazos
          </button>
          <button
            onClick={() => onSelectTab('legal')}
            className={`whitespace-nowrap pb-1 ${currentTab === 'legal' ? 'text-white font-bold border-b-2 border-blue-400' : ''}`}
          >
            Aviso Legal
          </button>
        </div>
      </div>
    </header>
  );
};
