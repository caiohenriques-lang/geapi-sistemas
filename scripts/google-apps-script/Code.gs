/**
 * =========================================================================
 * GOOGLE APPS SCRIPT — MÓDULO DE CONTROLE DE OFÍCIOS (GEAPI - SISTEMAS)
 * =========================================================================
 * 
 * Este script deve ser vinculado à planilha operacional oficial da PBH / GEAPI.
 * Ele fornece os endpoints REST (Web App) para:
 * 1. listarEquipamentos() -> Lê MATRIZ!D2:Z6152 filtrando contratos 2740/24, 2741/24 e 2742/24 (deduplica e ordena)
 * 2. listarOcorrenciasAbertas() -> Lê EQUIPAMENTOS OFF (col A preenchida e col I vazia)
 * 3. registrarParada() -> Escreve nova linha seletivamente em EQUIPAMENTOS OFF
 * 4. registrarRetorno() -> Localiza a ocorrência e complementa a mesma linha
 * 
 * REGRAS DE INTEGRIDADE:
 * - Utiliza LockService para evitar concorrência.
 * - Não sobrescreve colunas de fórmula (C, G, L) nem colunas não autorizadas.
 * - Localiza a última linha real com base na Coluna A.
 * - Suporta ID_CONTROLE (Coluna S) com fallback de chave composta (A + D + F).
 */

var SHEET_EQUIPAMENTOS_OFF = 'EQUIPAMENTOS OFF';
var SHEET_MATRIZ = 'MATRIZ';
var CACHE_KEY_EQUIPAMENTOS = 'GEAPI_EQUIPAMENTOS_LISTA_CT_2740_2741_2742';
var CACHE_TTL_EQUIPAMENTOS = 900; // 15 minutos (em segundos)
var CACHE_KEY_HISTORICO = 'GEAPI_HISTORICO_OFICIOS_CACHE_V1';
var CACHE_TTL_HISTORICO = 300; // 5 minutos (em segundos)
var CONTRATOS_PERMITIDOS = ['2740/24', '2741/24', '2742/24'];

// Mapeamento de Colunas (1-based index):
// A = 1 (CÓDIGO)
// B = 2
// C = 3 (CT / Fórmula - NÃO TOCAR)
// D = 4 (OF / OFÍCIO DE PARADA)
// E = 5 (INFORMADO I)
// F = 6 (DATA PARADA I)
// G = 7 (Fórmula - NÃO TOCAR)
// H = 8 (MOTIVO)
// I = 9 (OFÍCIO DE RETORNO)
// J = 10 (INFORMADO F)
// K = 11 (RETORNO F)
// L = 12 (Fórmula - NÃO TOCAR)
// M = 13 (HORÁRIO VANDALISMO)
// N = 14 (MEDIÇÃO)
// O = 15 (OBSERVAÇÃO)
// P = 16
// Q = 17
// R = 18 (TIPO)
// S = 19 (ID_CONTROLE)

/**
 * Ponto de entrada GET (Leituras)
 */
function doGet(e) {
  var params = e ? e.parameter : {};
  var action = params.action;

  try {
    if (action === 'listarEquipamentos') {
      var forceRefresh = (params.refresh === 'true' || params.refresh === '1');
      var equipamentos = getListaEquipamentos(forceRefresh);
      return jsonResponse({ ok: true, data: equipamentos });
    }

    if (action === 'listarOcorrenciasAbertas') {
      var abertas = getOcorrenciasAbertas();
      return jsonResponse({ ok: true, data: abertas });
    }

    if (action === 'listarHistorico' || action === 'listarHistoricoOficios') {
      var forceRefreshHist = (params.refresh === 'true' || params.refresh === '1');
      var historico = getHistoricoOficios(forceRefreshHist);
      return jsonResponse({ ok: true, data: historico });
    }

    if (action === 'version') {
      return jsonResponse({
        ok: true,
        data: {
          version: '2.0.0',
          service: 'GEAPI - Controle de Ofícios API v2'
        }
      });
    }

    // Ping / status de saúde
    return jsonResponse({
      ok: true,
      data: {
        status: 'online',
        service: 'GEAPI - Controle de Ofícios API v2',
        version: '2.0.0',
        timestamp: new Date().toISOString()
      }
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: {
        code: 'GET_ERROR',
        message: err.message || 'Erro ao processar requisição GET'
      }
    });
  }
}

/**
 * Ponto de entrada POST (Gravações)
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // Tenta adquirir o lock por até 30 segundos
    lock.waitLock(30000);
  } catch (lockErr) {
    return jsonResponse({
      ok: false,
      error: {
        code: 'LOCK_TIMEOUT',
        message: 'O sistema está processando outra operação no momento. Tente novamente em alguns segundos.'
      }
    });
  }

  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }

    var action = body.action || (e && e.parameter && e.parameter.action);

    if (action === 'registrarParada') {
      var resParada = handleRegistrarParada(body.payload || body);
      lock.releaseLock();
      return jsonResponse(resParada);
    }

    if (action === 'registrarRetorno') {
      var resRetorno = handleRegistrarRetorno(body.payload || body);
      lock.releaseLock();
      return jsonResponse(resRetorno);
    }

    lock.releaseLock();
    return jsonResponse({
      ok: false,
      error: {
        code: 'INVALID_ACTION',
        message: 'Ação não informada ou inválida.'
      }
    });
  } catch (err) {
    try { lock.releaseLock(); } catch (e) {}
    return jsonResponse({
      ok: false,
      error: {
        code: 'POST_ERROR',
        message: err.message || 'Erro interno ao processar gravação.'
      }
    });
  }
}

/**
 * 1. Lê a lista de códigos de equipamentos da aba MATRIZ!D2:Z6152 filtrando
 * EXCLUSIVAMENTE os contratos 2740/24, 2741/24 e 2742/24 com cache de alta performance.
 * 
 * OTIMIZAÇÃO:
 * - CacheService.getScriptCache() armazena a lista processada (TTL 15 min / 900s).
 * - Chave de cache dedicada: GEAPI_EQUIPAMENTOS_LISTA_CT_2740_2741_2742.
 * - Leitura da planilha é realizada em UMA ÚNICA operação de range: MATRIZ!D2:Z6152.
 * - Utiliza getDisplayValues() em uma única chamada (evita leituras célula a célula).
 * - Para cada linha:
 *   - CÓDIGO = primeira coluna do range D:Z (Coluna D)
 *   - CT = última coluna do range D:Z (Coluna Z)
 * - Filtra estritamente os contratos homologados: 2740/24, 2741/24 e 2742/24.
 * - Processamento eficiente em memória: ignora vazios, aplica trim, elimina duplicados e ordena alfanumericamente.
 * - Suporta divisão automática em chunks caso o tamanho total do JSON atinja o limite do CacheService.
 */
function getListaEquipamentos(forceRefresh) {
  var cache = CacheService.getScriptCache();

  // Invalida silenciosamente o cache antigo legado para não reutilizar dados sem filtro
  try {
    cache.remove('GEAPI_EQUIPAMENTOS_LISTA');
    cache.remove('GEAPI_EQUIPAMENTOS_LISTA_chunks');
  } catch (cleanLegacyErr) {}

  // 1. Tenta recuperar do cache se não for forçado
  if (!forceRefresh) {
    try {
      var cached = getFromScriptCache(cache, CACHE_KEY_EQUIPAMENTOS);
      if (cached && Array.isArray(cached) && cached.length > 0) {
        return cached;
      }
    } catch (cacheErr) {
      // Em caso de falha na leitura do cache, prossegue para a planilha
    }
  }

  // 2. Não está no cache: lê exclusivamente da aba oficial MATRIZ!D2:Z6152
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_MATRIZ);
  if (!sheet) {
    throw new Error('Aba "' + SHEET_MATRIZ + '" não encontrada na planilha.');
  }

  // UMA ÚNICA chamada de range e getDisplayValues() cobrindo da Coluna D à Coluna Z
  var range = sheet.getRange('D2:Z6152');
  var displayValues = range.getDisplayValues();
  var uniqueCodes = {};

  var allowedContratosMap = {
    '2740/24': true,
    '2741/24': true,
    '2742/24': true
  };

  for (var i = 0; i < displayValues.length; i++) {
    var row = displayValues[i];
    var rawCode = row[0]; // Primeira coluna do range (Coluna D = CÓDIGO)
    var rawCt = row[row.length - 1]; // Última coluna do range (Coluna Z = CONTRATO / CT)

    var ct = (rawCt !== null && rawCt !== undefined) ? String(rawCt).trim() : '';

    // Manter somente registros cujo CT seja exatamente: 2740/24, 2741/24 ou 2742/24
    if (allowedContratosMap[ct]) {
      var code = (rawCode !== null && rawCode !== undefined) ? String(rawCode).trim() : '';
      if (code.length > 0) {
        uniqueCodes[code] = true;
      }
    }
  }

  var list = Object.keys(uniqueCodes);
  // Ordenação alfanumérica crescente
  list.sort(function(a, b) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  });

  // 3. Salva no CacheService com TTL de 15 minutos (900s)
  try {
    putInScriptCache(cache, CACHE_KEY_EQUIPAMENTOS, list, CACHE_TTL_EQUIPAMENTOS);
  } catch (putErr) {
    // Falha silenciosa no cache não impede a entrega da lista
  }

  return list;
}

/**
 * Utilitários seguros para o CacheService do Apps Script (com suporte a chunks para listas longas)
 */
function getFromScriptCache(cache, key) {
  var chunksHeader = cache.get(key + '_chunks');
  if (chunksHeader) {
    var count = parseInt(chunksHeader, 10);
    var keys = [];
    for (var i = 0; i < count; i++) {
      keys.push(key + '_' + i);
    }
    var chunkMap = cache.getAll(keys);
    var full = '';
    for (var j = 0; j < count; j++) {
      var part = chunkMap[key + '_' + j];
      if (!part) return null;
      full += part;
    }
    return JSON.parse(full);
  }

  var single = cache.get(key);
  if (!single) return null;
  return JSON.parse(single);
}

function putInScriptCache(cache, key, data, ttlSeconds) {
  var json = JSON.stringify(data);
  // Limite individual do CacheService é 100KB (102.400 bytes). Margem de segurança: 90KB.
  if (json.length < 90000) {
    cache.put(key, json, ttlSeconds);
    cache.remove(key + '_chunks');
  } else {
    var chunkSize = 75000;
    var count = Math.ceil(json.length / chunkSize);
    var chunkMap = {};
    for (var i = 0; i < count; i++) {
      chunkMap[key + '_' + i] = json.substring(i * chunkSize, (i + 1) * chunkSize);
    }
    chunkMap[key + '_chunks'] = String(count);
    cache.putAll(chunkMap, ttlSeconds);
  }
}

/**
 * 2. Lista as ocorrências abertas na aba EQUIPAMENTOS OFF (col A != '' e col I == '')
 */
function getOcorrenciasAbertas() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_EQUIPAMENTOS_OFF);
  if (!sheet) {
    throw new Error('Aba "' + SHEET_EQUIPAMENTOS_OFF + '" não encontrada na planilha.');
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return [];
  }

  // Lê até a coluna S (19 colunas)
  var numCols = Math.max(19, sheet.getLastColumn());
  var range = sheet.getRange(2, 1, lastRow - 1, numCols);
  var values = range.getValues();
  var tz = ss.getSpreadsheetTimeZone();

  var abertas = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var codigo = row[0] ? String(row[0]).trim() : '';
    var oficioRetorno = row[8] ? String(row[8]).trim() : '';

    // Regra: Coluna A preenchida e Coluna I (OFÍCIO DE RETORNO) vazia = Ocorrência Aberta
    if (codigo.length > 0 && oficioRetorno.length === 0) {
      var oficioParada = row[3] ? String(row[3]).trim() : '';
      var informadoI = formatDateValue(row[4], tz);
      var dataParadaI = formatDateValue(row[5], tz);
      var motivo = row[7] ? String(row[7]).trim() : '';
      var horarioVandalismo = row[12] ? formatTimeValue(row[12]) : '';
      var observacao = row[14] ? String(row[14]).trim() : '';
      var idControle = (row.length >= 19 && row[18]) ? String(row[18]).trim() : '';

      abertas.push({
        rowNumber: i + 2,
        codigo: codigo,
        oficioParada: oficioParada,
        informadoI: informadoI,
        dataParadaI: dataParadaI,
        motivo: motivo,
        horarioVandalismo: horarioVandalismo,
        observacao: observacao,
        idControle: idControle
      });
    }
  }

  return abertas;
}

/**
 * 2.1. Lê o relatório histórico de todas as paradas e retornos da aba EQUIPAMENTOS OFF.
 * 
 * DESEMPENHO E INTEGRIDADE:
 * - Leitura em bloco com getDisplayValues() e getValues() em uma única chamada.
 * - Considera somente linhas onde CÓDIGO (Coluna A) esteja preenchido.
 * - Ignora as milhares de linhas vazias pré-preenchidas com fórmulas.
 * - CacheService com TTL de 5 minutos (300s).
 * - Retorna os campos exatos do relatório: ct, codigo, tipo, motivo, oficioParada, dataParada, oficioRetorno, dataRetorno.
 */
function getHistoricoOficios(forceRefresh) {
  var cache = CacheService.getScriptCache();

  // 1. Tenta recuperar do cache se não for forçado
  if (!forceRefresh) {
    try {
      var cached = getFromScriptCache(cache, CACHE_KEY_HISTORICO);
      if (cached && Array.isArray(cached)) {
        return cached;
      }
    } catch (cacheErr) {}
  }

  // 2. Lê da planilha oficial
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_EQUIPAMENTOS_OFF);
  if (!sheet) {
    throw new Error('Aba "' + SHEET_EQUIPAMENTOS_OFF + '" não encontrada na planilha.');
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return [];
  }

  // Lê em bloco da linha 2 até a última linha, cobrindo da Coluna A até R (18 colunas)
  var numCols = Math.max(18, sheet.getLastColumn());
  var range = sheet.getRange(2, 1, lastRow - 1, numCols);
  var displayValues = range.getDisplayValues();
  var values = range.getValues();
  var tz = ss.getSpreadsheetTimeZone();

  var historico = [];

  for (var i = 0; i < displayValues.length; i++) {
    var dRow = displayValues[i];
    var vRow = values[i];
    var rawCodigo = dRow[0];
    var codigo = (rawCodigo !== null && rawCodigo !== undefined) ? String(rawCodigo).trim() : '';

    // Considera SOMENTE linhas onde CÓDIGO esteja preenchido
    if (codigo.length > 0) {
      var ct = dRow[2] ? String(dRow[2]).trim() : '';
      var oficioParada = dRow[3] ? String(dRow[3]).trim() : '';
      var dataParada = formatDateValue(vRow[5], tz) || (dRow[5] ? String(dRow[5]).trim() : '');
      var motivo = dRow[7] ? String(dRow[7]).trim() : '';
      var oficioRetorno = dRow[8] ? String(dRow[8]).trim() : '';
      var dataRetorno = formatDateValue(vRow[10], tz) || (dRow[10] ? String(dRow[10]).trim() : '');
      var tipo = (dRow.length >= 18 && dRow[17]) ? String(dRow[17]).trim() : '';

      historico.push({
        rowNumber: i + 2,
        ct: ct,
        codigo: codigo,
        tipo: tipo,
        motivo: motivo,
        oficioParada: oficioParada,
        dataParada: dataParada,
        oficioRetorno: oficioRetorno,
        dataRetorno: dataRetorno
      });
    }
  }

  // 3. Salva no CacheService com TTL de 5 minutos (300s)
  try {
    putInScriptCache(cache, CACHE_KEY_HISTORICO, historico, CACHE_TTL_HISTORICO);
  } catch (putErr) {}

  return historico;
}

/**
 * Validador de formato de ofício (número/ano com conteúdo antes e depois da barra)
 */
function isValidOficioFormat(str) {
  if (!str) return false;
  var s = String(str).trim();
  if (s.indexOf('/') === -1) return false;
  var parts = s.split('/');
  if (parts.length < 2) return false;
  var before = parts[0].trim();
  var after = parts.slice(1).join('/').trim();
  return before.length > 0 && after.length > 0;
}

/**
 * Validador estrito de data ISO (YYYY-MM-DD) com verificação real de calendário
 */
function isValidISODate(str) {
  if (!str) return false;
  var s = String(str).trim();
  var match = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  var year = parseInt(match[1], 10);
  var month = parseInt(match[2], 10);
  var day = parseInt(match[3], 10);

  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;

  var d = new Date(year, month - 1, day);
  return d.getFullYear() === year && (d.getMonth() + 1) === month && d.getDate() === day;
}

/**
 * Converte com segurança formatos ISO (YYYY-MM-DD) ou BR (DD/MM/AAAA ou DD/MM/AA)
 * em uma string canônica YYYY-MM-DD validada no calendário real.
 * Retorna null se a data for inválida ou inexistente.
 */
function ensureISODate(str) {
  if (!str) return null;
  var s = String(str).trim();
  if (isValidISODate(s)) {
    return s;
  }
  // Se estiver em formato brasileiro DD/MM/AAAA ou DD/MM/AA
  var brMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (brMatch) {
    var day = parseInt(brMatch[1], 10);
    var month = parseInt(brMatch[2], 10);
    var rawYear = brMatch[3];
    var year = rawYear.length === 2 ? (2000 + parseInt(rawYear, 10)) : parseInt(rawYear, 10);
    var candidate = year + '-' + ('0' + month).slice(-2) + '-' + ('0' + day).slice(-2);
    if (isValidISODate(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Escreve com segurança uma data em uma célula do Google Sheets garantindo
 * persistência física no banco de dados e formato visual DD/MM/AAAA.
 * Usa abordagem híbrida e defensiva: tenta Date nativo e, se necessário, aplica
 * fallback em texto plano formatado DD/MM/AAAA para garantir que o Sheets nunca
 * fique com célula vazia.
 */
function writeDateToCell(sheet, row, col, isoDateStr, dateObj) {
  var range = sheet.getRange(row, col);
  var parts = String(isoDateStr).substring(0, 10).split('-');
  var y = parts[0];
  var m = parts[1];
  var d = parts[2];
  var brStr = d + '/' + m + '/' + y;

  // 1. Tenta gravar o Date nativo formatado como dd/MM/yyyy
  try {
    range.setValue(dateObj);
    range.setNumberFormat('dd/MM/yyyy');
  } catch (err) {
    range.setNumberFormat('@').setValue(brStr);
  }

  // 2. Verificação imediata: se a célula ainda não possui valor
  var raw = range.getValue();
  var disp = range.getDisplayValue();
  var isFilled = (
    (raw instanceof Date && !isNaN(raw.getTime())) ||
    (typeof raw === 'number' && raw > 0) ||
    (disp && String(disp).trim().length > 0)
  );

  // Se a gravação com Date não surtiu efeito na célula, persiste como string formatada BR
  if (!isFilled) {
    range.setNumberFormat('@').setValue(brStr);
  }
}

/**
 * 3. Grava ocorrência(s) de PARADA (1 linha individual por equipamento com UUID próprio)
 * ARQUITETURA API V2:
 * - Validação estrita de todos os campos antes de tocar na planilha.
 * - Escrita atômica com formatação explícita de número/data.
 * - SpreadsheetApp.flush() forçado.
 * - Auditoria de integridade pós-escrita (Read-Back Verification).
 * - Rollback automático e imediato de todo o lote se qualquer data não for persistida.
 */
function handleRegistrarParada(payload) {
  if (!payload) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Payload não informado.' }
    };
  }

  // 1. Extrai lista de códigos (suporta array 'codigos' ou único 'codigo')
  var rawCodigos = [];
  if (Array.isArray(payload.codigos)) {
    rawCodigos = payload.codigos;
  } else if (payload.codigo) {
    rawCodigos = [payload.codigo];
  }

  var uniqueCodigos = [];
  var seen = {};
  for (var c = 0; c < rawCodigos.length; c++) {
    var cod = String(rawCodigos[c] || '').trim();
    if (cod.length > 0 && !seen[cod.toUpperCase()]) {
      seen[cod.toUpperCase()] = true;
      uniqueCodigos.push(cod);
    }
  }

  if (uniqueCodigos.length === 0) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Nenhum equipamento válido foi selecionado para registro da parada.'
      }
    };
  }

  // 2. Validação do formato do ofício de parada (número/ano)
  if (!isValidOficioFormat(payload.oficioParada)) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Informe o ofício no formato número/ano. Ex.: 187/26.'
      }
    };
  }

  // 3. Validação do motivo
  if (!payload.motivo || String(payload.motivo).trim().length === 0) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'O motivo da parada é obrigatório.'
      }
    };
  }

  // 4. Validação de horário para vandalismo
  if (String(payload.motivo).trim() === 'VANDALISMO/FURTO' && (!payload.horarioVandalismo || String(payload.horarioVandalismo).trim().length === 0)) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Horário do vandalismo é obrigatório quando o motivo é VANDALISMO/FURTO.'
      }
    };
  }

  // 5. Validação rigorosa e normalização das datas de parada
  var isoInformadoI = ensureISODate(payload.informadoI);
  var isoDataParadaI = ensureISODate(payload.dataParadaI);

  if (!isoInformadoI || !isoDataParadaI) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'As datas do ofício e da parada são obrigatórias, devem existir no calendário e estar completas no formato DD/MM/AAAA.'
      }
    };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_EQUIPAMENTOS_OFF);
  if (!sheet) {
    throw new Error('Aba "' + SHEET_EQUIPAMENTOS_OFF + '" não encontrada na planilha.');
  }

  var tz = ss.getSpreadsheetTimeZone();
  var startRow = findNextRealRowByColumnA(sheet);

  var dateInformadoI = parseDateInTz(isoInformadoI, tz);
  var dateDataParadaI = parseDateInTz(isoDataParadaI, tz);

  if (!dateInformadoI || !dateDataParadaI) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Falha ao processar as datas fornecidas para o fuso horário da planilha.'
      }
    };
  }

  var createdRows = [];
  var createdIds = [];
  var shouldHighlight = (
    payload.acompanharEquipamento === true ||
    payload.acompanharEquipamento === 'true' ||
    payload.acompanharEquipamento === 1 ||
    payload.acompanharEquipamento === '1'
  );

  // EXECUÇÃO DA TRANSAÇÃO COM BLINDAGEM DE ROLLBACK
  try {
    for (var i = 0; i < uniqueCodigos.length; i++) {
      var targetRow = startRow + i;
      var idControle = Utilities.getUuid();
      createdRows.push(targetRow);
      createdIds.push(idControle);

      // A: CÓDIGO (Coluna 1)
      sheet.getRange(targetRow, 1).setValue(uniqueCodigos[i]);

      // D: OF / OFÍCIO DE PARADA (Coluna 4 - preserva zeros e formatação textual)
      sheet.getRange(targetRow, 4).setNumberFormat('@').setValue(String(payload.oficioParada).trim());

      // E: INFORMADO I (Coluna 5 - persistência segura com fallback)
      writeDateToCell(sheet, targetRow, 5, isoInformadoI, dateInformadoI);

      // F: DATA PARADA I (Coluna 6 - persistência segura com fallback)
      writeDateToCell(sheet, targetRow, 6, isoDataParadaI, dateDataParadaI);

      // H: MOTIVO (Coluna 8)
      sheet.getRange(targetRow, 8).setValue(String(payload.motivo).trim());

      // M: HORÁRIO VANDALISMO (Coluna 13 - apenas se motivo = VANDALISMO/FURTO)
      if (String(payload.motivo).trim() === 'VANDALISMO/FURTO' && payload.horarioVandalismo) {
        sheet.getRange(targetRow, 13).setNumberFormat('@').setValue(String(payload.horarioVandalismo).trim());
      }

      // O: OBSERVAÇÃO (Coluna 15)
      if (payload.observacao && String(payload.observacao).trim().length > 0) {
        sheet.getRange(targetRow, 15).setValue(String(payload.observacao).trim());
      }

      // S: ID_CONTROLE único (Coluna 19)
      sheet.getRange(targetRow, 19).setValue(idControle);

      // Se solicitado acompanhamento do equipamento, pinta a linha (A:S, colunas 1 a 19) com fundo vermelho
      if (shouldHighlight) {
        sheet.getRange(targetRow, 1, 1, 19).setBackground('#FF0000');
      }
    }

    // PERSISTÊNCIA IMEDIATA NO BANCO DO SHEETS
    SpreadsheetApp.flush();

    // AUDITORIA PÓS-ESCRITA (READ-BACK VERIFICATION):
    // Lê de volta cada linha gravada para garantir que nenhum campo vital ficou vazio
    for (var r = 0; r < createdRows.length; r++) {
      var checkRow = createdRows[r];
      var dispA = sheet.getRange(checkRow, 1).getDisplayValue();
      var rawA = sheet.getRange(checkRow, 1).getValue();
      var hasA = (dispA && String(dispA).trim().length > 0) || (rawA && String(rawA).trim().length > 0);

      var dispD = sheet.getRange(checkRow, 4).getDisplayValue();
      var rawD = sheet.getRange(checkRow, 4).getValue();
      var hasD = (dispD && String(dispD).trim().length > 0) || (rawD && String(rawD).trim().length > 0);

      var rawE = sheet.getRange(checkRow, 5).getValue();
      var dispE = sheet.getRange(checkRow, 5).getDisplayValue();
      var hasE = (rawE instanceof Date && !isNaN(rawE.getTime())) || (typeof rawE === 'number' && rawE > 0) || (dispE && String(dispE).trim().length > 0);

      var rawF = sheet.getRange(checkRow, 6).getValue();
      var dispF = sheet.getRange(checkRow, 6).getDisplayValue();
      var hasF = (rawF instanceof Date && !isNaN(rawF.getTime())) || (typeof rawF === 'number' && rawF > 0) || (dispF && String(dispF).trim().length > 0);

      // Auto-reparo imediato antes de falhar: reforça com fallback textual se necessário
      if (!hasE && isoInformadoI) {
        writeDateToCell(sheet, checkRow, 5, isoInformadoI, dateInformadoI);
        SpreadsheetApp.flush();
        rawE = sheet.getRange(checkRow, 5).getValue();
        dispE = sheet.getRange(checkRow, 5).getDisplayValue();
        hasE = (rawE instanceof Date && !isNaN(rawE.getTime())) || (typeof rawE === 'number' && rawE > 0) || (dispE && String(dispE).trim().length > 0);
      }

      if (!hasF && isoDataParadaI) {
        writeDateToCell(sheet, checkRow, 6, isoDataParadaI, dateDataParadaI);
        SpreadsheetApp.flush();
        rawF = sheet.getRange(checkRow, 6).getValue();
        dispF = sheet.getRange(checkRow, 6).getDisplayValue();
        hasF = (rawF instanceof Date && !isNaN(rawF.getTime())) || (typeof rawF === 'number' && rawF > 0) || (dispF && String(dispF).trim().length > 0);
      }

      if (!hasA || !hasD || !hasE || !hasF) {
        var strA = dispA || String(rawA || '');
        var strD = dispD || String(rawD || '');
        var strE = dispE || (rawE instanceof Date ? rawE.toISOString().slice(0, 10) : String(rawE || ''));
        var strF = dispF || (rawF instanceof Date ? rawF.toISOString().slice(0, 10) : String(rawF || ''));
        throw new Error('Inconsistência de gravação na linha ' + checkRow + ': dados vitais ausentes após escrita (A="' + strA + '", D="' + strD + '", E="' + strE + '", F="' + strF + '").');
      }

      if (shouldHighlight) {
        var checkBg = String(sheet.getRange(checkRow, 1).getBackground() || '').toLowerCase();
        if (checkBg !== '#ff0000' && checkBg !== 'red') {
          sheet.getRange(checkRow, 1, 1, 19).setBackground('#FF0000');
        }
      }
    }
  } catch (transactionErr) {
    // ROLLBACK IMEDIATO: Limpa todas as células criadas pelo lote para evitar linhas fantasmas/incompletas
    for (var rb = 0; rb < createdRows.length; rb++) {
      var rbRow = createdRows[rb];
      try {
        sheet.getRange(rbRow, 1).clearContent();
        sheet.getRange(rbRow, 4, 1, 3).clearContent(); // D, E, F
        sheet.getRange(rbRow, 8).clearContent(); // H
        sheet.getRange(rbRow, 13).clearContent(); // M
        sheet.getRange(rbRow, 15).clearContent(); // O
        sheet.getRange(rbRow, 19).clearContent(); // S
        sheet.getRange(rbRow, 1, 1, 19).setBackground(null);
      } catch (cleanErr) {}
    }
    SpreadsheetApp.flush();

    return {
      ok: false,
      error: {
        code: 'TRANSACTION_ROLLBACK',
        message: 'A operação de parada foi abortada e desfeita para proteger a integridade da planilha: ' + transactionErr.message
      }
    };
  }

  // Invalida o cache do relatório histórico para refletir imediatamente novos lançamentos
  try {
    var cache = CacheService.getScriptCache();
    cache.remove(CACHE_KEY_HISTORICO);
    cache.remove(CACHE_KEY_HISTORICO + '_chunks');
  } catch (e) {}

  var count = uniqueCodigos.length;
  var successMsg = count > 1
    ? (count + ' paradas registradas com sucesso com validação integral de datas.')
    : 'Parada registrada com sucesso com validação integral de datas.';

  return {
    ok: true,
    data: {
      message: successMsg,
      count: count,
      codigos: uniqueCodigos,
      ids: createdIds,
      rowNumber: startRow
    }
  };
}

/**
 * 4. Grava o RETORNO complementando a linha existente
 * ARQUITETURA API V2:
 * - Validação estrita de todos os campos de retorno antes de alterar a planilha.
 * - Localização segura da ocorrência (ID_CONTROLE prioritário, chave composta como fallback).
 * - Verificação de duplicidade de retorno (impede sobrescrever retorno já lançado).
 * - Backup dos valores anteriores da linha para rollback em caso de falha.
 * - Escrita com formatação explícita de data ('dd/mm/yyyy').
 * - SpreadsheetApp.flush() forçado.
 * - Auditoria de integridade pós-escrita (Read-Back Verification).
 * - Rollback automático se as datas do retorno não forem persistidas na planilha.
 */
function handleRegistrarRetorno(payload) {
  if (!payload) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Payload não informado.' }
    };
  }

  // 1. Validações preliminares obrigatórias de identificação
  if (!payload.codigo || String(payload.codigo).trim().length === 0) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Código do equipamento é obrigatório.' }
    };
  }

  if (!payload.oficioParada || String(payload.oficioParada).trim().length === 0) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Ofício da parada de referência é obrigatório.' }
    };
  }

  // 2. Validação do formato do ofício de retorno (número/ano)
  if (!isValidOficioFormat(payload.oficioRetorno)) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Informe o ofício de retorno no formato número/ano. Ex.: 187/26.'
      }
    };
  }

  // 3. Validação estrita e normalização das datas de retorno
  var isoInformadoF = ensureISODate(payload.informadoF);
  var isoRetornoF = ensureISODate(payload.retornoF);

  if (!isoInformadoF || !isoRetornoF) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'As datas do ofício de retorno e do retorno são obrigatórias, devem existir no calendário e estar completas no formato DD/MM/AAAA.'
      }
    };
  }

  // 4. Validação opcional de Medição
  var ALLOWED_MEDICAO = {
    'MANUAL': true,
    'PARCIAL': true,
    'SISTEMA TIVIC': true
  };
  var validMedicao = null;
  if (payload.medicao && String(payload.medicao).trim().length > 0) {
    var rawMed = String(payload.medicao).trim().toUpperCase();
    if (ALLOWED_MEDICAO[rawMed]) {
      validMedicao = rawMed;
    } else {
      return {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Valor inválido para o campo Medição. Opções permitidas: MANUAL, PARCIAL, SISTEMA TIVIC.'
        }
      };
    }
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_EQUIPAMENTOS_OFF);
  if (!sheet) {
    throw new Error('Aba "' + SHEET_EQUIPAMENTOS_OFF + '" não encontrada na planilha.');
  }

  var tz = ss.getSpreadsheetTimeZone();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return {
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Nenhuma ocorrência encontrada na planilha.' }
    };
  }

  var numCols = Math.max(19, sheet.getLastColumn());
  var values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();

  var targetRowIndex = -1;
  var targetRowData = null;

  // 5. Busca prioritária por ID_CONTROLE (coluna S = index 18)
  if (payload.idControle && String(payload.idControle).trim().length > 0) {
    var searchId = String(payload.idControle).trim();
    for (var i = 0; i < values.length; i++) {
      if (values[i].length >= 19 && String(values[i][18]).trim() === searchId) {
        targetRowIndex = i + 2;
        targetRowData = values[i];
        break;
      }
    }
  }

  // 6. Fallback: Busca pela chave composta (A + D [+ F]) para históricos sem ID
  if (targetRowIndex === -1) {
    var searchCod = String(payload.codigo).trim().toUpperCase();
    var searchOf = String(payload.oficioParada).trim().toUpperCase();
    var searchDataF = payload.dataParadaI ? normalizeDateString(payload.dataParadaI) : '';

    for (var j = 0; j < values.length; j++) {
      var rowCod = String(values[j][0] || '').trim().toUpperCase();
      var rowOf = String(values[j][3] || '').trim().toUpperCase();
      var rowDataF = formatDateValue(values[j][5], tz);

      // Se dataParadaI foi fornecida e preenchida na planilha, compara também
      var matchData = (!searchDataF || !rowDataF || rowDataF === searchDataF);

      if (rowCod === searchCod && rowOf === searchOf && matchData) {
        targetRowIndex = j + 2;
        targetRowData = values[j];
        break;
      }
    }
  }

  if (targetRowIndex === -1 || !targetRowData) {
    return {
      ok: false,
      error: {
        code: 'OCCURRENCE_NOT_FOUND',
        message: 'Não foi possível localizar a ocorrência original aberta correspondente na planilha.'
      }
    };
  }

  // PROTEÇÃO CONTRA DUPLO RETORNO:
  var currentOficioRetorno = sheet.getRange(targetRowIndex, 9).getValue();
  if (currentOficioRetorno !== null && currentOficioRetorno !== undefined && String(currentOficioRetorno).trim().length > 0) {
    return {
      ok: false,
      error: {
        code: 'ALREADY_CLOSED',
        message: 'Esta ocorrência já possui retorno registrado (Ofício ' + String(currentOficioRetorno).trim() + ').'
      }
    };
  }

  // BACKUP DOS VALORES ANTERIORES PARA ROLLBACK
  var prevOficioRetorno = sheet.getRange(targetRowIndex, 9).getValue();
  var prevInformadoF = sheet.getRange(targetRowIndex, 10).getValue();
  var prevRetornoF = sheet.getRange(targetRowIndex, 11).getValue();
  var prevMedicao = sheet.getRange(targetRowIndex, 14).getValue();
  var prevObs = sheet.getRange(targetRowIndex, 15).getValue();
  var prevId = sheet.getRange(targetRowIndex, 19).getValue();

  var dateInformadoF = parseDateInTz(isoInformadoF, tz);
  var dateRetornoF = parseDateInTz(isoRetornoF, tz);

  if (!dateInformadoF || !dateRetornoF) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Falha ao processar as datas do retorno para o fuso horário da planilha.'
      }
    };
  }

  var finalIdControle = payload.idControle;
  var currentIdInSheet = targetRowData.length >= 19 ? String(targetRowData[18] || '').trim() : '';
  if (!currentIdInSheet) {
    finalIdControle = Utilities.getUuid();
  }

  // EXECUÇÃO DA ESCRITA DO RETORNO COM BLINDAGEM DE ROLLBACK
  try {
    // I: OFÍCIO DE RETORNO (Coluna 9 - formato texto para preservar zeros)
    sheet.getRange(targetRowIndex, 9).setNumberFormat('@').setValue(String(payload.oficioRetorno).trim());

    // J: INFORMADO F (Coluna 10 - persistência segura com fallback)
    writeDateToCell(sheet, targetRowIndex, 10, isoInformadoF, dateInformadoF);

    // K: RETORNO F (Coluna 11 - persistência segura com fallback)
    writeDateToCell(sheet, targetRowIndex, 11, isoRetornoF, dateRetornoF);

    // N: MEDIÇÃO (Coluna 14 - se informada)
    if (validMedicao) {
      sheet.getRange(targetRowIndex, 14).setValue(validMedicao);
    }

    // O: OBSERVAÇÃO COMPLEMENTAR (Coluna 15)
    if (payload.complementoObservacao && String(payload.complementoObservacao).trim().length > 0) {
      var existingObs = String(prevObs || '').trim();
      var complemento = String(payload.complementoObservacao).trim();
      var finalObs = existingObs.length > 0 ? (existingObs + '\n' + complemento) : complemento;
      sheet.getRange(targetRowIndex, 15).setValue(finalObs);
    }

    // S: ID_CONTROLE único se não existia
    if (!currentIdInSheet && finalIdControle) {
      sheet.getRange(targetRowIndex, 19).setValue(finalIdControle);
    }

    // PERSISTÊNCIA IMEDIATA NO BANCO DO SHEETS
    SpreadsheetApp.flush();

    // AUDITORIA PÓS-ESCRITA (READ-BACK VERIFICATION):
    var dispI = sheet.getRange(targetRowIndex, 9).getDisplayValue();
    var rawI = sheet.getRange(targetRowIndex, 9).getValue();
    var hasI = (dispI && String(dispI).trim().length > 0) || (rawI && String(rawI).trim().length > 0);

    var rawJ = sheet.getRange(targetRowIndex, 10).getValue();
    var dispJ = sheet.getRange(targetRowIndex, 10).getDisplayValue();
    var hasJ = (rawJ instanceof Date && !isNaN(rawJ.getTime())) || (typeof rawJ === 'number' && rawJ > 0) || (dispJ && String(dispJ).trim().length > 0);

    var rawK = sheet.getRange(targetRowIndex, 11).getValue();
    var dispK = sheet.getRange(targetRowIndex, 11).getDisplayValue();
    var hasK = (rawK instanceof Date && !isNaN(rawK.getTime())) || (typeof rawK === 'number' && rawK > 0) || (dispK && String(dispK).trim().length > 0);

    // Auto-reparo imediato antes de falhar:
    if (!hasJ && isoInformadoF) {
      writeDateToCell(sheet, targetRowIndex, 10, isoInformadoF, dateInformadoF);
      SpreadsheetApp.flush();
      rawJ = sheet.getRange(targetRowIndex, 10).getValue();
      dispJ = sheet.getRange(targetRowIndex, 10).getDisplayValue();
      hasJ = (rawJ instanceof Date && !isNaN(rawJ.getTime())) || (typeof rawJ === 'number' && rawJ > 0) || (dispJ && String(dispJ).trim().length > 0);
    }

    if (!hasK && isoRetornoF) {
      writeDateToCell(sheet, targetRowIndex, 11, isoRetornoF, dateRetornoF);
      SpreadsheetApp.flush();
      rawK = sheet.getRange(targetRowIndex, 11).getValue();
      dispK = sheet.getRange(targetRowIndex, 11).getDisplayValue();
      hasK = (rawK instanceof Date && !isNaN(rawK.getTime())) || (typeof rawK === 'number' && rawK > 0) || (dispK && String(dispK).trim().length > 0);
    }

    if (!hasI || !hasJ || !hasK) {
      var strI = dispI || String(rawI || '');
      var strJ = dispJ || (rawJ instanceof Date ? rawJ.toISOString().slice(0, 10) : String(rawJ || ''));
      var strK = dispK || (rawK instanceof Date ? rawK.toISOString().slice(0, 10) : String(rawK || ''));
      throw new Error('Inconsistência de gravação no retorno da linha ' + targetRowIndex + ': datas ou ofício ausentes após escrita (I="' + strI + '", J="' + strJ + '", K="' + strK + '").');
    }
  } catch (returnErr) {
    // ROLLBACK IMEDIATO: Restaura os valores originais da linha
    try {
      sheet.getRange(targetRowIndex, 9).setValue(prevOficioRetorno);
      sheet.getRange(targetRowIndex, 10).setValue(prevInformadoF);
      sheet.getRange(targetRowIndex, 11).setValue(prevRetornoF);
      sheet.getRange(targetRowIndex, 14).setValue(prevMedicao);
      sheet.getRange(targetRowIndex, 15).setValue(prevObs);
      sheet.getRange(targetRowIndex, 19).setValue(prevId);
      SpreadsheetApp.flush();
    } catch (cleanErr) {}

    return {
      ok: false,
      error: {
        code: 'TRANSACTION_ROLLBACK',
        message: 'A operação de retorno foi abortada e desfeita para proteger a integridade da planilha: ' + returnErr.message
      }
    };
  }

  // Invalida o cache do relatório histórico para refletir imediatamente a alteração de status
  try {
    var cache = CacheService.getScriptCache();
    cache.remove(CACHE_KEY_HISTORICO);
    cache.remove(CACHE_KEY_HISTORICO + '_chunks');
  } catch (e) {}

  return {
    ok: true,
    data: {
      message: 'Retorno registrado com sucesso com validação integral de datas.',
      idControle: finalIdControle || currentIdInSheet,
      rowNumber: targetRowIndex
    }
  };
}

/**
 * Encontra a próxima linha real com base na Coluna A (ignora fórmulas pré-existentes em outras colunas)
 */
function findNextRealRowByColumnA(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return 2;
  }

  var colAValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  var lastFilledIndex = -1;

  for (var i = colAValues.length - 1; i >= 0; i--) {
    var cell = colAValues[i][0];
    if (cell !== null && cell !== undefined && String(cell).trim().length > 0) {
      lastFilledIndex = i;
      break;
    }
  }

  // Linha 2 + índice da última preenchida + 1
  return lastFilledIndex === -1 ? 2 : (2 + lastFilledIndex + 1);
}

/**
 * Utilitário de formatação de data
 */
function formatDateValue(val, tz) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return normalizeDateString(String(val));
}

/**
 * Utilitário de formatação de hora
 */
function formatTimeValue(val) {
  if (!val) return '';
  if (val instanceof Date) {
    var h = ('0' + val.getHours()).slice(-2);
    var m = ('0' + val.getMinutes()).slice(-2);
    return h + ':' + m;
  }
  var str = String(val).trim();
  if (/^\d{1,2}:\d{2}/.test(str)) {
    return str.substring(0, 5);
  }
  return str;
}

/**
 * Normaliza string de data para YYYY-MM-DD
 */
function normalizeDateString(str) {
  if (!str) return '';
  str = String(str).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.substring(0, 10);
  }
  // Se estiver em DD/MM/YYYY
  var parts = str.split('/');
  if (parts.length === 3) {
    var day = ('0' + parts[0]).slice(-2);
    var month = ('0' + parts[1]).slice(-2);
    var year = parts[2].length === 2 ? ('20' + parts[2]) : parts[2];
    return year + '-' + month + '-' + day;
  }
  return str;
}

/**
 * Cria objeto Date respeitando o fuso da planilha para evitar offset de dia.
 * Retorna null se a data for inválida ou inexistente no calendário.
 */
function parseDateInTz(rawDateStr, tz) {
  var iso = ensureISODate(rawDateStr);
  if (!iso) return null;
  var parts = iso.split('-');
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10) - 1;
  var d = parseInt(parts[2], 10);
  // Meio-dia (12:00:00) para neutralizar variações de fuso horário / horário de verão
  var dateObj = new Date(y, m, d, 12, 0, 0);
  return isNaN(dateObj.getTime()) ? null : dateObj;
}

/**
 * Helper para resposta JSON padronizada com cabeçalhos CORS
 */
function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
