import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db, appId } from "./firebase-config.js";

let profileData = null;
let computedDebts = [];
let debtFilter = 'open'; // 'open' | 'paid' | 'all'

const formatKz = (v) => new Intl.NumberFormat('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0) + ' Kz';

const formatDate = (dStr) => {
    if (!dStr) return '';
    const [y, m, d] = dStr.split('-');
    return `${d}/${m}/${y}`;
};

const parseLocalDate = (dStr) => {
    if (!dStr) return null;
    const parts = dStr.split('-');
    if (parts.length !== 3) return null;
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
};

window.toggleTheme = () => {
    document.documentElement.classList.toggle('dark');
    localStorage.setItem('versatil_theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    syncThemeIcon();
};

function syncThemeIcon() {
    const icon = document.getElementById('theme-icon');
    if (icon) {
        icon.className = document.documentElement.classList.contains('dark')
            ? 'ph-fill ph-sun text-xl text-amber-500'
            : 'ph ph-moon text-xl';
    }
}

function showError(title, desc) {
    document.getElementById('state-loading').classList.add('hidden');
    document.getElementById('state-content').classList.add('hidden');
    const errEl = document.getElementById('state-error');
    errEl.classList.remove('hidden');
    errEl.classList.add('flex');
    document.getElementById('error-title').textContent = title;
    document.getElementById('error-desc').textContent = desc;
}

// Recalcula proporcionalmente em tempo real para dívidas em aberto (e trava se já liquidada)
function computeDebtLive(item) {
    const base = parseFloat(item.baseAmount) || 0;
    const contractWeeks = Math.max(1, parseInt(item.durationWeeks) || 1);
    const interestRate = parseFloat(item.interestRate) || 0;
    const penaltyRate = item.penaltyRate !== undefined ? parseFloat(item.penaltyRate) : 5;
    const waivedPenaltyPct = parseFloat(item.waivedPenaltyPct) || 0;
    const waivedPenaltyKz = parseFloat(item.waivedPenaltyKz) || (base * (waivedPenaltyPct / 100));
    const isBusinessReceivable = (item.type || 'receber') === 'receber' && item.category !== 'amigo';

    if (item.isPaid) {
        const chargedWeeks = item.paidWeeks || item.chargedWeeks || contractWeeks;
        const finalAmount = parseFloat(item.finalAmount) || base;
        const interestAmount = item.interestAmount !== undefined ? parseFloat(item.interestAmount) : Math.max(0, finalAmount - base);
        return {
            ...item,
            base,
            contractWeeks,
            chargedWeeks,
            interestAmount,
            penaltyAmount: parseFloat(item.penaltyAmount) || 0,
            waivedPenaltyPct,
            waivedPenaltyKz,
            isLate: false,
            lateWeeks: 0,
            finalAmount
        };
    }

    if (!isBusinessReceivable) {
        return {
            ...item,
            base,
            contractWeeks,
            chargedWeeks: contractWeeks,
            interestAmount: 0,
            penaltyAmount: 0,
            waivedPenaltyPct: 0,
            waivedPenaltyKz: 0,
            isLate: false,
            lateWeeks: 0,
            finalAmount: base
        };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startObj = parseLocalDate(item.startDate);
    let chargedWeeks = contractWeeks;

    if (startObj) {
        const daysElapsed = Math.floor((today.getTime() - startObj.getTime()) / 86400000);
        chargedWeeks = daysElapsed <= 0 ? 1 : Math.min(contractWeeks, Math.max(1, Math.ceil(daysElapsed / 7)));
    }

    const interestAmount = base * (interestRate / 100) * chargedWeeks;
    let penaltyAmount = 0;
    let isLate = false;
    let lateWeeks = 0;

    const endObj = parseLocalDate(item.endDate);
    if (endObj && today > endObj) {
        const daysLate = Math.round((today.getTime() - endObj.getTime()) / 86400000);
        if (daysLate > 0) {
            isLate = true;
            lateWeeks = Math.ceil(daysLate / 7);
            const rawPenalty = base * (penaltyRate / 100) * lateWeeks;
            penaltyAmount = Math.max(0, rawPenalty - waivedPenaltyKz);
        }
    }

    return {
        ...item,
        base,
        contractWeeks,
        chargedWeeks,
        interestAmount,
        penaltyRate,
        penaltyAmount,
        waivedPenaltyPct,
        waivedPenaltyKz,
        isLate,
        lateWeeks,
        finalAmount: base + interestAmount + penaltyAmount
    };
}

window.setDebtFilter = (filterKey) => {
    debtFilter = filterKey;
    renderDebts();
};

function renderProfile() {
    document.getElementById('state-loading').classList.add('hidden');
    const content = document.getElementById('state-content');
    content.classList.remove('hidden');
    content.classList.add('flex');

    computedDebts = (profileData.debts || []).map(computeDebtLive);

    const openDebts = computedDebts.filter(d => !d.isPaid);
    const paidDebts = computedDebts.filter(d => d.isPaid);
    const hasLate = openDebts.some(d => d.isLate);

    // Se não houver nada em aberto, muda o filtro padrão para "paid" para não mostrar tela vazia
    if (openDebts.length === 0 && paidDebts.length > 0) {
        debtFilter = 'paid';
    }

    let totalOpen = 0;
    let totalPaid = 0;
    let totalInterestOnly = 0;

    computedDebts.forEach(d => {
        if (d.isPaid) {
            totalPaid += d.finalAmount;
        } else if ((d.type || 'receber') === 'receber') {
            totalOpen += d.finalAmount;
        }
        if (d.category !== 'amigo' && (d.type || 'receber') === 'receber') {
            totalInterestOnly += Math.max(0, d.interestAmount);
        }
    });

    // Cabeçalho
    document.getElementById('client-name').textContent = profileData.debtorName || 'Cliente';
    document.getElementById('client-category-badge').textContent = profileData.category === 'amigo' ? '🤝 Amigo / Pessoal' : '💼 Cliente Negócio';

    const statusBadge = document.getElementById('client-status-badge');
    if (openDebts.length === 0 && paidDebts.length > 0) {
        statusBadge.textContent = '✅ 100% Liquidado';
        statusBadge.className = 'text-[10px] font-extrabold uppercase tracking-wider bg-emerald-400/30 text-emerald-50 px-2.5 py-1 rounded-full';
    } else if (hasLate) {
        statusBadge.textContent = '⚠️ Com Atraso';
        statusBadge.className = 'text-[10px] font-extrabold uppercase tracking-wider bg-rose-500/80 text-white px-2.5 py-1 rounded-full';
    } else {
        statusBadge.textContent = '✨ Em Dia';
        statusBadge.className = 'text-[10px] font-extrabold uppercase tracking-wider bg-emerald-400/25 text-emerald-100 px-2.5 py-1 rounded-full';
    }

    if (profileData.updatedAt) {
        document.getElementById('client-updated').textContent = `Última sincronização: ${new Date(profileData.updatedAt).toLocaleString('pt-PT')}`;
    }

    // Resumo
    document.getElementById('stat-open').textContent = formatKz(totalOpen);
    document.getElementById('stat-paid').textContent = formatKz(totalPaid);
    document.getElementById('stat-debts-count').textContent = `${computedDebts.length} ${computedDebts.length === 1 ? 'empréstimo' : 'empréstimos'} no histórico.`;

    // Bónus (Pendente vs. Já Pago)
    const bonusRate = parseFloat(profileData.bonusRate) || 0;
    const bonusTotal = totalInterestOnly * (bonusRate / 100);
    const bonusPaid = Math.max(0, parseFloat(profileData.bonusPaidAmount) || 0);
    const bonusPending = Math.max(0, bonusTotal - bonusPaid);

    const bonusCard = document.getElementById('bonus-card');
    if (bonusRate > 0 || bonusPaid > 0) {
        bonusCard.classList.remove('hidden');
        document.getElementById('bonus-rate-label').textContent = `${bonusRate}% de bónus sobre o lucro dos juros`;
        document.getElementById('bonus-pending').textContent = formatKz(bonusPending);
        document.getElementById('bonus-paid').textContent = formatKz(bonusPaid);
        document.getElementById('bonus-total').textContent = formatKz(bonusTotal);

        const pill = document.getElementById('bonus-status-pill');
        if (bonusPending <= 0 && bonusPaid > 0) {
            pill.textContent = '✅ Tudo Pago';
            pill.className = 'text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-emerald-600 text-white';
        } else if (bonusPaid > 0) {
            pill.textContent = 'Parcialmente Pago';
            pill.className = 'text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-amber-500 text-white';
        } else {
            pill.textContent = 'A Receber';
            pill.className = 'text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-violet-600 text-white';
        }
    } else {
        bonusCard.classList.add('hidden');
    }

    // Contadores dos filtros
    document.getElementById('count-open').textContent = openDebts.length;
    document.getElementById('count-paid').textContent = paidDebts.length;
    document.getElementById('count-all').textContent = computedDebts.length;

    renderDebts();
}

function renderDebts() {
    const activeCls = 'px-3 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm transition-all';
    const inactiveCls = 'px-3 py-1 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 transition-all';

    document.getElementById('btn-debt-filter-open').className = debtFilter === 'open' ? activeCls : inactiveCls;
    document.getElementById('btn-debt-filter-paid').className = debtFilter === 'paid' ? activeCls : inactiveCls;
    document.getElementById('btn-debt-filter-all').className = debtFilter === 'all' ? activeCls : inactiveCls;

    const listEl = document.getElementById('debts-list');
    const filtered = computedDebts.filter(d => {
        if (debtFilter === 'open') return !d.isPaid;
        if (debtFilter === 'paid') return d.isPaid;
        return true;
    });

    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="bg-white dark:bg-slate-800 rounded-2xl p-8 text-center border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-400">Nenhum registo nesta categoria.</div>`;
        return;
    }

    listEl.innerHTML = filtered.map(d => {
        const isAmigo = d.category === 'amigo';
        const statusPill = d.isPaid
            ? `<span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">✅ Liquidado</span>`
            : (d.isLate
                ? `<span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300">⚠️ Atraso (${d.lateWeeks} sem.)</span>`
                : `<span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">⏳ No Prazo</span>`);

        const borderClass = d.isPaid
            ? 'border-slate-200 dark:border-slate-700 opacity-80'
            : (d.isLate
                ? 'border-rose-300 dark:border-rose-700 ring-1 ring-rose-300/60'
                : 'border-emerald-300/80 dark:border-emerald-700/70');

        const weekLabel = d.isPaid
            ? `${d.chargedWeeks}/${d.contractWeeks} sem.${d.paidDate ? ` • Pago em ${formatDate(d.paidDate)}` : ''}`
            : `${d.chargedWeeks}/${d.contractWeeks} sem. decorridas`;

        return `
        <div class="bg-white dark:bg-slate-800 rounded-2xl p-4 sm:p-5 border ${borderClass} shadow-sm space-y-3">
            <div class="flex items-start justify-between gap-2">
                <div>
                    <div class="flex flex-wrap items-center gap-1.5 mb-1">
                        ${statusPill}
                        ${isAmigo ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">🤝 Sem Juros</span>` : ''}
                    </div>
                    <p class="text-xs text-slate-500 dark:text-slate-400">
                        <i class="ph-fill ph-calendar"></i> ${formatDate(d.startDate) || '-'} até ${formatDate(d.endDate) || '-'}
                    </p>
                </div>
                <div class="text-right">
                    <p class="text-[10px] font-bold uppercase text-slate-400">${d.isPaid ? 'Total Pago' : 'Total Hoje'}</p>
                    <p class="text-lg font-extrabold ${d.isPaid ? 'text-slate-500 dark:text-slate-400' : (d.isLate ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')} whitespace-nowrap">${formatKz(d.finalAmount)}</p>
                </div>
            </div>

            <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700/70 text-xs space-y-1.5">
                <div class="flex justify-between">
                    <span class="text-slate-500 dark:text-slate-400">Valor Base (Emprestado):</span>
                    <span class="font-bold dark:text-slate-200">${formatKz(d.base)}</span>
                </div>
                ${!isAmigo ? `
                <div class="flex justify-between">
                    <span class="text-slate-500 dark:text-slate-400">Juros Proporcionais (${d.interestRate || 0}% • ${weekLabel}):</span>
                    <span class="font-bold dark:text-slate-200">${formatKz(d.interestAmount)}</span>
                </div>` : ''}
                ${d.waivedPenaltyKz > 0 ? `
                <div class="flex justify-between text-amber-600 dark:text-amber-400">
                    <span>Multa Perdoada (${d.waivedPenaltyPct ? `-${d.waivedPenaltyPct}%` : 'Ajuste'}):</span>
                    <span class="font-bold">-${formatKz(d.waivedPenaltyKz)}</span>
                </div>` : ''}
                ${d.penaltyAmount > 0 ? `
                <div class="flex justify-between text-rose-500 font-bold">
                    <span>Multa de Atraso (${d.penaltyRate}%/sem s/ base):</span>
                    <span>+${formatKz(d.penaltyAmount)}</span>
                </div>` : ''}
            </div>
        </div>`;
    }).join('');
}

async function initPortal() {
    syncThemeIcon();
    const params = new URLSearchParams(window.location.search);
    const profileId = params.get('profileId');
    const token = params.get('t');

    if (!profileId || !token) {
        showError("Link Incompleto", "Este endereço não contém os dados de acesso do perfil. Solicita o link completo à Versátil Trade.");
        return;
    }

    try {
        const snap = await getDoc(doc(db, 'artifacts', appId, 'public_debtor_profiles', profileId));
        if (!snap.exists()) {
            showError("Perfil Não Encontrado", "Este perfil já não está disponível ou o link foi removido.");
            return;
        }
        const data = snap.data();
        if (data.shareToken !== token) {
            showError("Acesso Negado", "O código de verificação deste link é inválido.");
            return;
        }
        profileData = data;
        renderProfile();
    } catch (err) {
        console.error(err);
        showError("Erro de Ligação", "Não foi possível carregar os dados neste momento. Tenta recarregar a página.");
    }
}

initPortal();
