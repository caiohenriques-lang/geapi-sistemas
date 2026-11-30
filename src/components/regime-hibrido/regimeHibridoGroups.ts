import type { RegimeHibridoServidor } from '../../types/regimeHibrido';
import { normalizeText } from '../../services/regimeHibridoService';

export type RegimeHibridoGrupoKey = 'leo-maier' | 'jonathan-duarte' | 'outros';

export interface RegimeHibridoGroupMemberSpec {
  bt: string;
  nome: string;
  aliases?: string[];
}

export interface RegimeHibridoGroupDefinition {
  key: Exclude<RegimeHibridoGrupoKey, 'outros'>;
  label: string;
  shortLabel: string;
  members: RegimeHibridoGroupMemberSpec[];
}

/**
 * Fonte única local de classificação dos grupos operacionais do Regime Híbrido.
 * Mantida separada do parser oficial da planilha CSV.
 */
export const REGIME_HIBRIDO_GROUPS: {
  leoMaier: RegimeHibridoGroupDefinition;
  jonathanDuarte: RegimeHibridoGroupDefinition;
} = {
  leoMaier: {
    key: 'leo-maier',
    label: 'Equipe Léo Maier',
    shortLabel: 'EQUIPE LÉO MAIER',
    members: [
      { bt: '1704', nome: 'LEONARDO BARROS VINHAL MAIER' },
      { bt: '951', nome: 'LÚCIA CRISTINA FIGUEIREDO GUEDES' },
      { bt: '1705', nome: 'EDIJANE CARDOSO', aliases: ['EDUIANE CARDOSO'] },
      { bt: '1548', nome: 'JARDEL RODRIGUES DE AGUIAR' },
      { bt: '1750', nome: 'JOSIMEIRE LOURDES DE SOUZA' },
      { bt: '1700', nome: 'MIRIAN ALVES DE SOUZA' },
      { bt: '316', nome: 'RAQUEL LIMA NASCIMENTO' },
      { bt: '1991', nome: 'REGINALDO PEREIRA DO NASCIMENTO' },
      { bt: '696', nome: 'SOLANGE APARECIDA MENDES PORTES' },
      { bt: '2014', nome: 'VALDECI PEREIRA DE AZEVEDO' },
      { bt: '1903', nome: 'WANDERSON COSTA PENA' },
      { bt: '1687', nome: 'RICARDO JOSE DE ALMEIDA COSTA' },
    ],
  },
  jonathanDuarte: {
    key: 'jonathan-duarte',
    label: 'Equipe Jonathan Duarte',
    shortLabel: 'EQUIPE JONATHAN DUARTE',
    members: [
      { bt: '1768', nome: 'JONATHAN DUARTE AMORIM LIMA' },
      { bt: '1928', nome: 'DILMA MARIA DA SILVA COSTA' },
      { bt: '1837', nome: 'VÂNIA JESUS DA ASSUNÇÃO' },
      { bt: '1437', nome: 'ANTÔNIO EMERSON GUIMARÃES' },
      {
        bt: '608',
        nome: 'CARLOS HENRIQUE TRÓPIA REQUENA',
        aliases: ['CARLOS HENRIQUE TRÓIA REQUENA'],
      },
      { bt: '858', nome: 'RONARO DE ANDRADE FERREIRA' },
      { bt: '1647', nome: 'ANDERSON MAGALHÃES DE AGUIAR' },
      { bt: '1589', nome: 'GISELLE SIMOES DA SILVA' },
      { bt: '1814', nome: 'JÉSSICA DE OLIVEIRA FONSECA' },
      { bt: '725', nome: 'FLÁVIO ANDRÉ DE CASTRO BRAGA' },
    ],
  },
};

export const REGIME_HIBRIDO_GROUP_FILTER_OPTIONS: Array<{
  key: 'todos' | RegimeHibridoGrupoKey;
  label: string;
}> = [
  { key: 'todos', label: 'Todos os grupos' },
  { key: 'leo-maier', label: REGIME_HIBRIDO_GROUPS.leoMaier.label },
  {
    key: 'jonathan-duarte',
    label: REGIME_HIBRIDO_GROUPS.jonathanDuarte.label,
  },
  { key: 'outros', label: 'Outros' },
];

function normalizeBt(bt?: string): string {
  return String(bt || '').trim();
}

function matchesMemberName(
  servidorNomeNormalizado: string,
  member: RegimeHibridoGroupMemberSpec
): boolean {
  if (!servidorNomeNormalizado) return false;
  if (normalizeText(member.nome) === servidorNomeNormalizado) return true;
  if (member.aliases) {
    return member.aliases.some(
      (alias) => normalizeText(alias) === servidorNomeNormalizado
    );
  }
  return false;
}

function matchesGroup(
  servidor: RegimeHibridoServidor,
  group: RegimeHibridoGroupDefinition
): boolean {
  const srvBt = normalizeBt(servidor.bt);
  const srvNameNorm =
    servidor.nomeNormalizado || normalizeText(servidor.nomeOriginal);

  return group.members.some((member) => {
    const memberBt = normalizeBt(member.bt);
    const btMatch = Boolean(srvBt && memberBt && srvBt === memberBt);
    const nameMatch = matchesMemberName(srvNameNorm, member);

    // Se há duplicidade conhecida no BT ou se o BT estiver ausente, exige confirmação pelo nome normalizado
    if (servidor.btDuplicado || !srvBt) {
      return nameMatch;
    }

    // Sem duplicidade de BT: identifica prioritariamente pelo BT ou pelo nome normalizado
    return btMatch || nameMatch;
  });
}

export function getRegimeHibridoGrupo(servidor: RegimeHibridoServidor): {
  key: RegimeHibridoGrupoKey;
  label: string;
} {
  if (matchesGroup(servidor, REGIME_HIBRIDO_GROUPS.leoMaier)) {
    return {
      key: REGIME_HIBRIDO_GROUPS.leoMaier.key,
      label: REGIME_HIBRIDO_GROUPS.leoMaier.label,
    };
  }

  if (matchesGroup(servidor, REGIME_HIBRIDO_GROUPS.jonathanDuarte)) {
    return {
      key: REGIME_HIBRIDO_GROUPS.jonathanDuarte.key,
      label: REGIME_HIBRIDO_GROUPS.jonathanDuarte.label,
    };
  }

  return {
    key: 'outros',
    label: 'Outros',
  };
}

export type RegimeHibridoDisplayBlockId =
  | 'caio'
  | 'leo-maier'
  | 'jorge'
  | 'jonathan'
  | 'outros';

export interface RegimeHibridoDisplayBlock {
  id: Exclude<RegimeHibridoDisplayBlockId, 'outros'>;
  label: string;
  leaderBt: string;
  members: RegimeHibridoGroupMemberSpec[];
}

/**
 * Ordem operacional oficial de exibição das linhas na Escala Mensal,
 * reproduzindo os 4 blocos sequenciais da planilha de origem sem alterar o parser.
 */
export const REGIME_HIBRIDO_DISPLAY_BLOCKS: RegimeHibridoDisplayBlock[] = [
  {
    id: 'caio',
    label: 'Bloco Caio',
    leaderBt: '1748',
    members: [
      { bt: '1748', nome: 'CAIO HENRIQUES DE O. L. CORDEIRO' },
      { bt: '1613', nome: 'LARA SILVA PIMENTEL SANTOS' },
      { bt: '1478', nome: 'MARCOS PORTUGAL HORTA' },
      {
        bt: '1914',
        nome: 'RENATA MARIA OTONI DE ASSIS',
        aliases: ['RENATA MARIA OTON DE ASSIS'],
      },
      { bt: '468', nome: 'VÂNIA DIAS MACHADO' },
    ],
  },
  {
    id: 'leo-maier',
    label: 'Bloco Léo Maier',
    leaderBt: '1704',
    members: [
      { bt: '1704', nome: 'LEONARDO BARROS VINHAL MAIER' },
      { bt: '951', nome: 'LÚCIA CRISTINA FIGUEIREDO GUEDES' },
      {
        bt: '1705',
        nome: 'EDIJANE CARDOSO',
        aliases: ['EDJANE CARDOSO', 'EDUIANE CARDOSO'],
      },
      { bt: '1548', nome: 'JARDEL RODRIGUES DE AGUIAR' },
      { bt: '1750', nome: 'JOSIMEIRE LOURDES DE SOUZA' },
      { bt: '1700', nome: 'MIRIAN ALVES DE SOUZA' },
      { bt: '316', nome: 'RAQUEL LIMA NASCIMENTO' },
      { bt: '1991', nome: 'REGINALDO PEREIRA DO NASCIMENTO' },
      { bt: '696', nome: 'SOLANGE APARECIDA MENDES PORTES' },
      { bt: '2014', nome: 'VALDECI PEREIRA DE AZEVEDO' },
      { bt: '1903', nome: 'WANDERSON COSTA PENA' },
      { bt: '1687', nome: 'RICARDO JOSE DE ALMEIDA COSTA' },
    ],
  },
  {
    id: 'jorge',
    label: 'Bloco Jorge',
    leaderBt: '709',
    members: [
      { bt: '709', nome: 'JORGE RAMALHO NETO' },
      { bt: '2084', nome: 'FILIPE LUIZ COELHO MELO' },
      { bt: '1530', nome: 'FLÁVIO DE OLIVEIRA SILVA' },
    ],
  },
  {
    id: 'jonathan',
    label: 'Bloco Jonathan',
    leaderBt: '1768',
    members: [
      { bt: '1768', nome: 'JONATHAN DUARTE AMORIM LIMA' },
      { bt: '1928', nome: 'DILMA MARIA DA SILVA COSTA' },
      { bt: '1837', nome: 'VÂNIA JESUS DA ASSUNÇÃO' },
      { bt: '1437', nome: 'ANTÔNIO EMERSON GUIMARÃES' },
      {
        bt: '608',
        nome: 'CARLOS HENRIQUE TRÓPIA REQUENA',
        aliases: ['CARLOS HENRIQUE TRÓIA REQUENA'],
      },
      { bt: '858', nome: 'RONARO DE ANDRADE FERREIRA' },
      { bt: '1647', nome: 'ANDERSON MAGALHÃES DE AGUIAR' },
      { bt: '1589', nome: 'GISELLE SIMOES DA SILVA' },
      { bt: '1814', nome: 'JÉSSICA DE OLIVEIRA FONSECA' },
      { bt: '725', nome: 'FLÁVIO ANDRÉ DE CASTRO BRAGA' },
    ],
  },
];

export interface ServidorDisplayPlacement {
  blockId: RegimeHibridoDisplayBlockId;
  blockLabel: string;
  blockIndex: number;
  memberIndex: number;
  isLeader: boolean;
}

function matchesBlockMember(
  servidor: RegimeHibridoServidor,
  member: RegimeHibridoGroupMemberSpec
): boolean {
  const srvBt = normalizeBt(servidor.bt);
  const memberBt = normalizeBt(member.bt);
  const srvNameNorm =
    servidor.nomeNormalizado || normalizeText(servidor.nomeOriginal);

  const btMatch = Boolean(srvBt && memberBt && srvBt === memberBt);
  const nameMatch = matchesMemberName(srvNameNorm, member);

  // Em caso de BT duplicado conhecido ou ausente, confirma obrigatoriamente pelo nome normalizado
  if (servidor.btDuplicado || !srvBt) {
    return nameMatch;
  }

  return btMatch || nameMatch;
}

export function getServidorDisplayPlacement(
  servidor: RegimeHibridoServidor
): ServidorDisplayPlacement {
  for (
    let blockIndex = 0;
    blockIndex < REGIME_HIBRIDO_DISPLAY_BLOCKS.length;
    blockIndex++
  ) {
    const block = REGIME_HIBRIDO_DISPLAY_BLOCKS[blockIndex];
    for (
      let memberIndex = 0;
      memberIndex < block.members.length;
      memberIndex++
    ) {
      const member = block.members[memberIndex];
      if (matchesBlockMember(servidor, member)) {
        const isLeader =
          normalizeBt(member.bt) === normalizeBt(block.leaderBt);
        return {
          blockId: block.id,
          blockLabel: block.label,
          blockIndex,
          memberIndex,
          isLeader,
        };
      }
    }
  }

  return {
    blockId: 'outros',
    blockLabel: 'Outros',
    blockIndex: REGIME_HIBRIDO_DISPLAY_BLOCKS.length,
    memberIndex: Number.MAX_SAFE_INTEGER,
    isLeader: false,
  };
}

export function sortServidoresEscalaMensal(
  servidores: RegimeHibridoServidor[]
): RegimeHibridoServidor[] {
  return [...servidores].sort((a, b) => {
    const pa = getServidorDisplayPlacement(a);
    const pb = getServidorDisplayPlacement(b);

    if (pa.blockIndex !== pb.blockIndex) {
      return pa.blockIndex - pb.blockIndex;
    }
    if (pa.memberIndex !== pb.memberIndex) {
      return pa.memberIndex - pb.memberIndex;
    }
    const alphaCmp = a.nomeExibicao.localeCompare(b.nomeExibicao, 'pt-BR');
    if (alphaCmp !== 0) {
      return alphaCmp;
    }
    return a.rowNumber - b.rowNumber;
  });
}

