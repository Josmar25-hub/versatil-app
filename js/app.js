import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { doc, collection, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { auth, db, appId } from "./firebase-config.js";

let userId = null;
let records = [];
let debtorProfiles = [];
let selectedProfileId = null;
let profileListFilter = 'open'; // 'open' | 'paid' | 'all'
let cofreRecords = [];
let goals = [];
let pedidos = [];
let posts = [];
let favoriteGoals = [];
let alambamentoQtd = {};
let healthProducts = [];
let skincareSchedule = {};
let mealPlans = {};
let carinhosList = [];
let carinhoFilter = 'all';
let readingSession = { title: '', url: '', totalPages: 0, pageP1: 0, pageP2: 0 };
let readingLibrary = [];
let readingNotes = [];
let readerZoom = 100;

let unsubDebts, unsubDebtorProfiles, unsubCofre, unsubGoals, unsubPedidos, unsubPosts, unsubFavs, unsubAlambamento, unsubHealth, unsubSkincare, unsubMeals, unsubCarinhos, unsubReadingBook, unsubReadingLibrary, unsubReadingNotes;
let selectedSkincareDate = null;
let soundNotificationsEnabled = localStorage.getItem('versatil_sound_enabled') !== 'false';
let triggeredAlarmsCache = {};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const bindEvent = (id, event, handler) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(event, handler);
    return el;
};

const formatKz = (v) => new Intl.NumberFormat('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0) + ' Kz';
const formatDate = (dStr) => {
    if (!dStr) return '';
    const [y, m, d] = dStr.split('-');
    return `${d}/${m}/${y}`;
};
const getTodayISO = () => {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
};
const parseLocalDate = (dStr) => {
    if (!dStr) return null;
    const parts = dStr.split('-');
    if (parts.length !== 3) return null;
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
};

/* =========================================================================
   NAVEGAÇÃO, TEMA, TOASTS & BACKUP
   ========================================================================= */
window.switchTab = (tabId) => {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('bg-white', 'dark:bg-slate-700', 'text-indigo-600', 'text-pink-600', 'text-gold-600', 'text-emerald-500', 'text-rose-500', 'text-violet-500', 'shadow-sm');
        btn.classList.add('text-slate-600');
    });
    const targetTab = document.getElementById(tabId);
    if (targetTab) targetTab.classList.remove('hidden');
    const active = document.getElementById(`btn-${tabId}`);
    if (active) {
        active.classList.remove('text-slate-600');
        let highlightClass = 'text-indigo-600';
        if (tabId === 'tab-redes') highlightClass = 'text-pink-600';
        if (tabId === 'tab-alambamento') highlightClass = 'text-gold-600';
        if (tabId === 'tab-saude') highlightClass = 'text-emerald-500';
        if (tabId === 'tab-carinhos') highlightClass = 'text-rose-500';
        if (tabId === 'tab-leitura') highlightClass = 'text-violet-500';
        active.classList.add('bg-white', 'dark:bg-slate-700', 'shadow-sm', highlightClass);
        active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    if (tabId === 'tab-dividas') updateFinanceDashboard();
    if (tabId === 'tab-pedidos') renderPedidos();
    if (tabId === 'tab-metas') renderGoals();
    if (tabId === 'tab-carinhos') renderCarinhos();
    if (tabId === 'tab-leitura') { renderReadingUI(); renderReadingLibrary(); renderReadingNotes(); }
};

window.toggleTheme = () => {
    document.documentElement.classList.toggle('dark');
    localStorage.setItem('versatil_theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    const themeIcon = document.getElementById('theme-icon');
    if (themeIcon) themeIcon.className = document.documentElement.classList.contains('dark') ? 'ph-fill ph-sun text-xl text-amber-500' : 'ph ph-moon text-xl';
};

window.showToast = (msg, type = 'success') => {
    const c = document.getElementById('toast-container');
    if (!c) return;
    const t = document.createElement('div');
    t.className = `toast-enter ${type === 'error' ? 'bg-rose-500' : (type === 'info' ? 'bg-blue-500' : 'bg-emerald-500')} text-white px-4 py-3 rounded-xl flex items-center gap-2 text-sm shadow-lg pointer-events-auto`;
    t.innerHTML = `<i class="ph-bold ${type === 'error' ? 'ph-warning-circle' : (type === 'info' ? 'ph-info' : 'ph-check')} text-lg"></i> ${msg}`;
    c.appendChild(t);
    setTimeout(() => {
        t.classList.replace('toast-enter', 'toast-exit');
        setTimeout(() => t.remove(), 300);
    }, 3000);
};

window.toggleDizimoOption = (show) => {
    const el = document.getElementById('dizimo-checkbox-container');
    if (el) el.style.display = show ? 'flex' : 'none';
};

window.toggleAmigo = (isAmigo) => {
    const penCont = document.getElementById('penalty-container');
    if (penCont) penCont.style.display = isAmigo ? 'none' : 'block';
    if (isAmigo) {
        const intEl = document.getElementById('interest');
        const penEl = document.getElementById('penaltyRate');
        if (intEl) intEl.value = 0;
        if (penEl) penEl.value = 0;
        updatePrev();
    }
};

window.exportBackup = () => {
    if (records.length === 0 && cofreRecords.length === 0 && goals.length === 0) {
        showToast("Sem dados para exportar", "info");
        return;
    }
    const data = {
        dataAtual: new Date().toISOString(),
        caixa: cofreRecords,
        dividas: records,
        perfisDevedores: debtorProfiles,
        metas: goals,
        pedidos: pedidos,
        marketing: posts,
        saude: healthProducts,
        skincare: skincareSchedule,
        planoAlimentar: mealPlans,
        carinhos: carinhosList,
        leitura: readingSession,
        bibliotecaLeitura: readingLibrary,
        notasLeitura: readingNotes
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Versatil_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    showToast("Backup transferido!");
};

/* =========================================================================
   CENTRAL DE CONFIGURAÇÕES + ABA HARDWARE (AJUSTE DE DÍVIDAS EM CURSO)
   ========================================================================= */
window.switchSettingsTab = (tabName = 'geral') => {
    const pGeral = document.getElementById('settings-panel-geral');
    const pHw = document.getElementById('settings-panel-hardware');
    const bGeral = document.getElementById('btn-settings-tab-geral');
    const bHw = document.getElementById('btn-settings-tab-hardware');

    if (tabName === 'hardware') {
        if (pGeral) pGeral.classList.add('hidden');
        if (pHw) pHw.classList.remove('hidden');
        if (bGeral) bGeral.className = 'py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-600 transition-all flex items-center justify-center gap-1.5';
        if (bHw) bHw.className = 'py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-300 shadow-sm transition-all flex items-center justify-center gap-1.5';
        populateHardwareDebts();
    } else {
        if (pHw) pHw.classList.add('hidden');
        if (pGeral) pGeral.classList.remove('hidden');
        if (bHw) bHw.className = 'py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-amber-600 transition-all flex items-center justify-center gap-1.5';
        if (bGeral) bGeral.className = 'py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm transition-all flex items-center justify-center gap-1.5';
    }
};

window.openSettings = (initialTab = 'geral') => {
    const n1El = document.getElementById('input-name1');
    const n2El = document.getElementById('input-name2');
    if (n1El) n1El.value = localStorage.getItem('versatil_name1') || 'Josemar';
    if (n2El) n2El.value = localStorage.getItem('versatil_name2') || 'Kiriana';
    const tutEnabled = localStorage.getItem('versatil_tutorial_disabled_forever') !== 'true';
    const tutCb = document.getElementById('toggle-tutorial-forever');
    if (tutCb) tutCb.checked = tutEnabled;
    updateSoundToggleUI();
    switchSettingsTab(initialTab);
    const modal = document.getElementById('settings-modal');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
};

window.closeSettings = () => {
    const modal = document.getElementById('settings-modal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
};

window.saveSettings = () => {
    const n1El = document.getElementById('input-name1');
    const n2El = document.getElementById('input-name2');
    localStorage.setItem('versatil_name1', (n1El && n1El.value.trim()) || 'Josemar');
    localStorage.setItem('versatil_name2', (n2El && n2El.value.trim()) || 'Kiriana');
    updateNamesUI();
    renderReadingUI();
    showToast("Nomes dos sócios atualizados!");
};

window.updateNamesUI = () => {
    const n1 = localStorage.getItem('versatil_name1') || 'Josemar';
    const n2 = localStorage.getItem('versatil_name2') || 'Kiriana';
    const dualName = `${n1} & ${n2}`;

    if (document.getElementById('login-subtitle')) document.getElementById('login-subtitle').textContent = dualName;
    if (document.getElementById('nav-subtitle')) document.getElementById('nav-subtitle').textContent = dualName;
    if (document.getElementById('metas-title-1')) document.getElementById('metas-title-1').innerHTML = `<div class="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-indigo-200 dark:bg-indigo-800 flex items-center justify-center text-sm sm:text-base shrink-0">👨🏽‍💻</div>Metas do(a) ${n1}`;
    if (document.getElementById('metas-title-2')) document.getElementById('metas-title-2').innerHTML = `<div class="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-rose-200 dark:bg-rose-800 flex items-center justify-center text-sm sm:text-base shrink-0">👩🏾‍✈️</div>Metas do(a) ${n2}`;
};

function populateHardwareDebts() {
    const selectEl = document.getElementById('hw-debt-select');
    const fieldsEl = document.getElementById('hw-debt-fields');
    const emptyMsg = document.getElementById('hw-no-debts-msg');
    if (!selectEl) return;

    const activeDebts = records.filter(r => !r.isPaid);
    if (activeDebts.length === 0) {
        selectEl.innerHTML = `<option value="">Sem dívidas em curso</option>`;
        if (fieldsEl) fieldsEl.classList.add('hidden');
        if (emptyMsg) emptyMsg.classList.remove('hidden');
        return;
    }

    if (fieldsEl) fieldsEl.classList.remove('hidden');
    if (emptyMsg) emptyMsg.classList.add('hidden');

    const prevVal = selectEl.value;
    selectEl.innerHTML = activeDebts.map(d => {
        const c = getDynamicAmount(d);
        return `<option value="${d.id}">${d.name || 'Sem nome'} — ${formatKz(c.currentAmount)} (Vence: ${formatDate(d.endDate) || '-'})</option>`;
    }).join('');

    if (prevVal && activeDebts.some(d => d.id === prevVal)) {
        selectEl.value = prevVal;
    }
    loadSelectedHardwareDebt();
}

window.loadSelectedHardwareDebt = () => {
    const selectEl = document.getElementById('hw-debt-select');
    if (!selectEl || !selectEl.value) return;
    const rec = records.find(r => r.id === selectEl.value);
    if (!rec) return;

    const base = rec.baseAmount !== undefined ? parseFloat(rec.baseAmount) : (parseFloat(rec.amount) || 0);
    let existingWaivePct = parseFloat(rec.waivedPenaltyPct) || 0;
    if (!existingWaivePct && rec.waivedPenalty && base > 0) {
        existingWaivePct = parseFloat(((parseFloat(rec.waivedPenalty) / base) * 100).toFixed(2));
    }

    const durEl = document.getElementById('hw-debt-duration');
    const endEl = document.getElementById('hw-debt-enddate');
    const intEl = document.getElementById('hw-debt-interest');
    const penRateEl = document.getElementById('hw-debt-penalty-rate');
    const waivePctEl = document.getElementById('hw-debt-waive-pct');

    if (durEl) durEl.value = parseInt(rec.duration) || 1;
    if (endEl) endEl.value = rec.endDate || getTodayISO();
    if (intEl) intEl.value = parseFloat(rec.interest) || 0;
    if (penRateEl) penRateEl.value = rec.penaltyRate !== undefined ? parseFloat(rec.penaltyRate) : 5;
    if (waivePctEl) waivePctEl.value = existingWaivePct;

    recalcHardwareDebtPreview(false);
};

window.forgivePenaltyStep = (pctStep = 5) => {
    const waiveEl = document.getElementById('hw-debt-waive-pct');
    if (!waiveEl) return;
    const curr = parseFloat(waiveEl.value) || 0;
    waiveEl.value = parseFloat((curr + pctStep).toFixed(2));
    recalcHardwareDebtPreview(false);
    showToast(`Perdão de -${pctStep}% aplicado na prévia! Clica em Guardar para confirmar.`, "info");
};

window.resetPenaltyWaiver = () => {
    const waiveEl = document.getElementById('hw-debt-waive-pct');
    if (waiveEl) waiveEl.value = 0;
    recalcHardwareDebtPreview(false);
};

window.recalcHardwareDebtPreview = (recalcEndFromDuration = false) => {
    const selectEl = document.getElementById('hw-debt-select');
    if (!selectEl || !selectEl.value) return;
    const rec = records.find(r => r.id === selectEl.value);
    if (!rec) return;

    const base = rec.baseAmount !== undefined ? parseFloat(rec.baseAmount) : (parseFloat(rec.amount) || 0);
    const durEl = document.getElementById('hw-debt-duration');
    const endEl = document.getElementById('hw-debt-enddate');
    const intEl = document.getElementById('hw-debt-interest');
    const penRateEl = document.getElementById('hw-debt-penalty-rate');
    const waivePctEl = document.getElementById('hw-debt-waive-pct');

    const weeks = Math.max(1, parseInt(durEl && durEl.value) || 1);
    const interestRate = Math.max(0, parseFloat(intEl && intEl.value) || 0);
    const penaltyRate = Math.max(0, parseFloat(penRateEl && penRateEl.value) || 0);
    const waivePct = Math.max(0, parseFloat(waivePctEl && waivePctEl.value) || 0);

    if (recalcEndFromDuration && rec.startDate && endEl) {
        const startObj = parseLocalDate(rec.startDate);
        if (startObj) {
            const nextEnd = new Date(startObj.getTime() + weeks * 7 * 86400000);
            endEl.value = nextEnd.getFullYear() + '-' + String(nextEnd.getMonth() + 1).padStart(2, '0') + '-' + String(nextEnd.getDate()).padStart(2, '0');
        }
    }

    const endDateStr = (endEl && endEl.value) || rec.endDate || '';
    const simulatedRec = {
        ...rec,
        duration: weeks,
        endDate: endDateStr,
        interest: interestRate,
        penaltyRate,
        waivedPenaltyPct: waivePct,
        waivedPenalty: 0,
        amount: base + (base * (interestRate / 100) * weeks)
    };
    const sim = getDynamicAmount(simulatedRec);

    const infoEl = document.getElementById('hw-debt-waive-kz-info');
    const pBaseInt = document.getElementById('hw-preview-base-int');
    const pPen = document.getElementById('hw-preview-penalty');
    const pTot = document.getElementById('hw-preview-total');

    if (infoEl) infoEl.textContent = `Desconto aplicado na multa: -${formatKz(sim.waivedPenaltyKz)} (${waivePct}% do bruto)`;
    if (pBaseInt) pBaseInt.textContent = `${formatKz(sim.base + sim.totalInterest)} (${sim.chargedWeeks}/${sim.contractWeeks} sem.)`;
    if (pPen) pPen.textContent = formatKz(sim.penalty);
    if (pTot) pTot.textContent = formatKz(sim.currentAmount);
};

bindEvent('hardware-debt-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const selectEl = document.getElementById('hw-debt-select');
    if (!selectEl || !selectEl.value) return;
    const debtId = selectEl.value;
    const rec = records.find(r => r.id === debtId);
    if (!rec) return;

    const base = rec.baseAmount !== undefined ? parseFloat(rec.baseAmount) : (parseFloat(rec.amount) || 0);
    const weeks = Math.max(1, parseInt(document.getElementById('hw-debt-duration').value) || 1);
    const endDate = document.getElementById('hw-debt-enddate').value || rec.endDate || '';
    const interestRate = Math.max(0, parseFloat(document.getElementById('hw-debt-interest').value) || 0);
    const penaltyRate = Math.max(0, parseFloat(document.getElementById('hw-debt-penalty-rate').value) || 0);
    const waivedPenaltyPct = Math.max(0, parseFloat(document.getElementById('hw-debt-waive-pct').value) || 0);
    const updatedAmount = base + (base * (interestRate / 100) * weeks);

    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debts', debtId), {
        duration: weeks,
        endDate,
        interest: interestRate,
        penaltyRate,
        waivedPenaltyPct,
        waivedPenalty: 0,
        amount: updatedAmount
    });

    Object.assign(rec, {
        duration: weeks,
        endDate,
        interest: interestRate,
        penaltyRate,
        waivedPenaltyPct,
        waivedPenalty: 0,
        amount: updatedAmount
    });

    if (rec.profileId) {
        const prof = debtorProfiles.find(p => p.id === rec.profileId);
        if (prof) {
            try { await syncPublicDebtorProfile(prof); } catch (err) {}
        }
    }

    updateFinanceDashboard();
    populateHardwareDebts();
    showToast("Ajuste de Hardware guardado na dívida! 🛠️✅");
});

/* =========================================================================
   INICIALIZAÇÃO & AUTENTICAÇÃO
   ========================================================================= */
async function initApp() {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            userId = user.uid;
            document.getElementById('login-screen').classList.add('hidden');
            document.getElementById('app-container').classList.remove('hidden');
            document.getElementById('app-container').classList.add('flex');
            loadData();
            setTimeout(checkTutorial, 900);
            checkMonthlyReportBanner();
            fetchOnlineNutritionTip();
        } else {
            document.getElementById('login-screen').classList.remove('hidden');
            document.getElementById('app-container').classList.add('hidden');
            if (unsubDebts) unsubDebts();
            if (unsubDebtorProfiles) unsubDebtorProfiles();
            if (unsubCofre) unsubCofre();
            if (unsubGoals) unsubGoals();
            if (unsubPedidos) unsubPedidos();
            if (unsubPosts) unsubPosts();
            if (unsubFavs) unsubFavs();
            if (unsubAlambamento) unsubAlambamento();
            if (unsubHealth) unsubHealth();
            if (unsubSkincare) unsubSkincare();
            if (unsubMeals) unsubMeals();
            if (unsubCarinhos) unsubCarinhos();
            if (unsubReadingBook) unsubReadingBook();
            if (unsubReadingLibrary) unsubReadingLibrary();
            if (unsubReadingNotes) unsubReadingNotes();
        }
    });

    loadCalcState();
    updateNamesUI();
    updateSoundToggleUI();
    const themeIcon = document.getElementById('theme-icon');
    if (themeIcon) themeIcon.className = document.documentElement.classList.contains('dark') ? 'ph-fill ph-sun text-xl text-amber-500' : 'ph ph-moon text-xl';

    const isPinned = localStorage.getItem('versatil_pin_defaults') === 'true';
    const pinCb = document.getElementById('pinDefaults');
    if (pinCb) {
        pinCb.checked = isPinned;
        if (isPinned) {
            if (localStorage.getItem('versatil_def_duration') && document.getElementById('duration')) document.getElementById('duration').value = localStorage.getItem('versatil_def_duration');
            if (localStorage.getItem('versatil_def_interest') && document.getElementById('interest')) document.getElementById('interest').value = localStorage.getItem('versatil_def_interest');
            if (localStorage.getItem('versatil_def_penalty') && document.getElementById('penaltyRate')) document.getElementById('penaltyRate').value = localStorage.getItem('versatil_def_penalty');
            calcEnd();
        }
    }

    document.addEventListener('fullscreenchange', syncFullscreenButtonUI);
    setInterval(checkActivityAlarms, 25000);
}

bindEvent('pinDefaults', 'change', (e) => {
    localStorage.setItem('versatil_pin_defaults', e.target.checked);
    if (e.target.checked) {
        const durEl = document.getElementById('duration');
        const intEl = document.getElementById('interest');
        const penEl = document.getElementById('penaltyRate');
        if (durEl) localStorage.setItem('versatil_def_duration', durEl.value);
        if (intEl) localStorage.setItem('versatil_def_interest', intEl.value);
        if (penEl) localStorage.setItem('versatil_def_penalty', penEl.value);
        showToast("Padrões fixados! ✅");
    }
});

['duration', 'interest', 'penaltyRate'].forEach(id => {
    bindEvent(id, 'input', (e) => {
        const pinEl = document.getElementById('pinDefaults');
        if (pinEl && pinEl.checked) {
            localStorage.setItem('versatil_def_' + id, e.target.value);
        }
    });
});

bindEvent('login-form', 'submit', async (e) => {
    e.preventDefault();
    try {
        await signInWithEmailAndPassword(auth, document.getElementById('login-email').value, document.getElementById('login-password').value);
        showToast("Bem-vindo!");
    } catch (err) {
        showToast("Erro login", "error");
    }
});

window.logoutApp = async () => {
    await signOut(auth);
    showToast("Sessão terminada");
};

function loadData() {
    const todayStr = getTodayISO();
    if (document.getElementById('goal-date-filter')) document.getElementById('goal-date-filter').value = todayStr;
    if (document.getElementById('meal-plan-date')) document.getElementById('meal-plan-date').value = todayStr;

    unsubDebts = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'debts'), (s) => {
        records = s.docs.map(d => ({ id: d.id, ...d.data() }));
        updateFinanceDashboard();
    });

    unsubDebtorProfiles = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'debtor_profiles'), (s) => {
        debtorProfiles = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        if (selectedProfileId && !debtorProfiles.some(p => p.id === selectedProfileId)) {
            selectedProfileId = null;
        }
        renderDebtorProfilesUI();
        updateFinanceDashboard();
    });

    unsubCofre = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'cofre'), (s) => {
        cofreRecords = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt);
        updateFinanceDashboard();
        renderCofre();
    });

    unsubGoals = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'goals'), (s) => {
        goals = s.docs.map(d => ({ id: d.id, ...d.data() }));
        renderGoals();
    });

    unsubPedidos = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'pedidos'), (s) => {
        pedidos = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt);
        renderPedidos();
    });

    unsubPosts = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'posts'), (s) => {
        posts = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt);
        renderPosts();
    });

    unsubFavs = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'favorites'), (s) => {
        favoriteGoals = s.docs.map(d => ({ id: d.id, ...d.data() }));
    });

    unsubAlambamento = onSnapshot(doc(db, 'artifacts', appId, 'users', userId, 'alambamento', 'status'), (d) => {
        if (d.exists()) { alambamentoQtd = d.data().qtd || {}; } else { alambamentoQtd = {}; }
        renderAlambamento();
    });

    unsubHealth = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'health_inv'), (s) => {
        healthProducts = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt);
        renderHealthInventory();
        renderSkincareCalendar();
    });

    unsubSkincare = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'skincare_cal'), (s) => {
        skincareSchedule = {};
        s.docs.forEach(d => { skincareSchedule[d.id] = d.data(); });
        cleanupOldSkincare();
        renderSkincareCalendar();
    });

    unsubMeals = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'meal_plans'), (s) => {
        mealPlans = {};
        s.docs.forEach(d => { mealPlans[d.id] = d.data(); });
        loadMealPlanForSelectedDate();
        renderUpcomingMeals();
    });

    unsubCarinhos = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'carinhos'), (s) => {
        const rawList = s.docs.map(d => ({ id: d.id, ...d.data() }));
        cleanupExpiredCarinhos(rawList);
        carinhosList = rawList.filter(c => !isCarinhoExpired(c)).sort((a, b) => b.createdAt - a.createdAt);
        renderCarinhos();
    });

    unsubReadingBook = onSnapshot(doc(db, 'artifacts', appId, 'users', userId, 'reading', 'current_book'), (d) => {
        if (d.exists()) {
            readingSession = { title: '', url: '', totalPages: 0, pageP1: 0, pageP2: 0, ...d.data() };
        }
        renderReadingUI();
        renderReadingLibrary();
    });

    unsubReadingLibrary = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'reading_library'), (s) => {
        readingLibrary = s.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
        renderReadingLibrary();
    });

    unsubReadingNotes = onSnapshot(collection(db, 'artifacts', appId, 'users', userId, 'reading_notes'), (s) => {
        readingNotes = s.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => b.createdAt - a.createdAt);
        renderReadingNotes();
    });
}

/* =========================================================================
   SALA DE LEITURA (GOOGLE DRIVE + BIBLIOTECA + ZOOM + TELA CHEIA NO APP)
   ========================================================================= */
function extractDrivePreviewUrl(rawUrl) {
    if (!rawUrl) return '';
    const trimmed = rawUrl.trim();
    const matchFile = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (matchFile && matchFile[1]) return `https://drive.google.com/file/d/${matchFile[1]}/preview`;
    const matchId = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (matchId && matchId[1]) return `https://drive.google.com/file/d/${matchId[1]}/preview`;
    return trimmed;
}

function applyReaderZoomUI() {
    const labelEl = document.getElementById('label-reader-zoom');
    if (labelEl) labelEl.textContent = `${readerZoom}%`;
    const frameEl = document.getElementById('reading-iframe');
    if (frameEl) {
        const scale = readerZoom / 100;
        frameEl.style.transform = `scale(${scale})`;
        frameEl.style.transformOrigin = 'top center';
        frameEl.style.width = `${10000 / readerZoom}%`;
        frameEl.style.height = `${10000 / readerZoom}%`;
    }
}

window.adjustReaderZoom = (delta) => { readerZoom = Math.min(200, Math.max(70, readerZoom + delta)); applyReaderZoomUI(); };
window.resetReaderZoom = () => { readerZoom = 100; applyReaderZoomUI(); };

async function upsertBookInLibrary({ title, url, totalPages, pageP1 = 0, pageP2 = 0 }) {
    if (!userId || !url) return;
    const existing = readingLibrary.find(b => b.url === url || b.title.toLowerCase() === title.toLowerCase());
    if (existing) {
        await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'reading_library', existing.id), {
            title, url, totalPages: totalPages || existing.totalPages || 0, pageP1, pageP2, updatedAt: Date.now()
        });
    } else {
        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'reading_library'), {
            title, url, totalPages: totalPages || 0, pageP1, pageP2, createdAt: Date.now(), updatedAt: Date.now()
        });
    }
}

bindEvent('reading-book-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const title = document.getElementById('reading-book-title').value.trim();
    const url = document.getElementById('reading-book-url').value.trim();
    const totalPages = parseInt(document.getElementById('reading-book-total-pages').value) || 0;

    await setDoc(doc(db, 'artifacts', appId, 'users', userId, 'reading', 'current_book'), {
        title, url, totalPages, pageP1: 0, pageP2: 0, updatedAt: Date.now()
    }, { merge: true });

    await upsertBookInLibrary({ title, url, totalPages, pageP1: 0, pageP2: 0 });
    showToast(`"${title}" guardado na biblioteca e aberto! 📚`);
});

window.openBookFromLibrary = async (bookId) => {
    if (!userId) return;
    const book = readingLibrary.find(b => b.id === bookId);
    if (!book) return;
    await setDoc(doc(db, 'artifacts', appId, 'users', userId, 'reading', 'current_book'), {
        title: book.title, url: book.url, totalPages: book.totalPages || 0, pageP1: book.pageP1 || 0, pageP2: book.pageP2 || 0, updatedAt: Date.now()
    }, { merge: true });
    showToast(`A abrir "${book.title}"... 📖`);
};

window.deleteBookFromLibrary = async (bookId) => {
    if (userId && confirm("Remover este livro da biblioteca?")) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'reading_library', bookId));
        showToast("Livro removido da biblioteca.", "info");
    }
};

function renderReadingLibrary() {
    const listEl = document.getElementById('reading-library-list');
    const countEl = document.getElementById('reading-library-count');
    if (!listEl) return;
    if (countEl) countEl.textContent = `${readingLibrary.length} ${readingLibrary.length === 1 ? 'livro' : 'livros'}`;
    if (readingLibrary.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-400 italic py-2">Nenhum livro salvo ainda. Adiciona um livro acima para ficar na biblioteca.</p>`;
        return;
    }
    listEl.innerHTML = readingLibrary.map(b => {
        const isCurrent = readingSession.url && b.url === readingSession.url;
        return `
        <div class="p-3 rounded-xl border ${isCurrent ? 'bg-violet-50/80 dark:bg-violet-900/25 border-violet-300 dark:border-violet-700' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'} flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
                <p class="text-xs font-bold text-slate-800 dark:text-white truncate">${b.title}</p>
                <p class="text-[10px] text-slate-500 dark:text-slate-400">${isCurrent ? '<span class="text-violet-600 dark:text-violet-400 font-bold">● A ler agora</span>' : `Págs: ${b.pageP1 || 0} / ${b.pageP2 || 0}${b.totalPages ? ` de ${b.totalPages}` : ''}`}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" onclick="openBookFromLibrary('${b.id}')" class="px-2.5 py-1 rounded-lg ${isCurrent ? 'bg-violet-200 dark:bg-violet-800 text-violet-900 dark:text-violet-100' : 'bg-violet-600 hover:bg-violet-700 text-white'} text-[11px] font-bold transition-colors">${isCurrent ? 'Ativo' : 'Ler'}</button>
                <button type="button" onclick="deleteBookFromLibrary('${b.id}')" class="p-1 text-slate-400 hover:text-rose-500 transition-colors" title="Remover da biblioteca"><i class="ph-fill ph-trash text-sm"></i></button>
            </div>
        </div>`;
    }).join('');
}

function syncFullscreenButtonUI() {
    const stageEl = document.getElementById('reading-stage-box');
    const labelEl = document.getElementById('label-reader-fullscreen');
    const iconEl = document.getElementById('icon-reader-fullscreen');
    const isFs = !!(document.fullscreenElement && stageEl && document.fullscreenElement === stageEl);
    if (labelEl) labelEl.textContent = isFs ? 'Sair da Tela Cheia' : 'Tela Cheia';
    if (iconEl) iconEl.className = isFs ? 'ph-bold ph-arrows-in-simple' : 'ph-bold ph-arrows-out-simple';
}

window.toggleReaderFullscreen = async () => {
    const stageEl = document.getElementById('reading-stage-box');
    if (!stageEl) return;
    try {
        if (!document.fullscreenElement) {
            if (stageEl.requestFullscreen) await stageEl.requestFullscreen();
        } else if (document.exitFullscreen) {
            await document.exitFullscreen();
        }
    } catch (e) {
        showToast("Não foi possível alternar a tela cheia neste dispositivo.", "info");
    }
};

window.setReaderPage = async (partnerKey, newVal) => {
    if (!userId) return;
    let pageNum = parseInt(newVal);
    if (isNaN(pageNum) || pageNum < 0) pageNum = 0;
    if (readingSession.totalPages > 0 && pageNum > readingSession.totalPages) pageNum = readingSession.totalPages;
    const field = partnerKey === 'p1' ? 'pageP1' : 'pageP2';
    const updatedP1 = partnerKey === 'p1' ? pageNum : (readingSession.pageP1 || 0);
    const updatedP2 = partnerKey === 'p2' ? pageNum : (readingSession.pageP2 || 0);

    await setDoc(doc(db, 'artifacts', appId, 'users', userId, 'reading', 'current_book'), { [field]: pageNum, updatedAt: Date.now() }, { merge: true });
    if (readingSession.url) {
        await upsertBookInLibrary({ title: readingSession.title || 'Livro Atual', url: readingSession.url, totalPages: readingSession.totalPages || 0, pageP1: updatedP1, pageP2: updatedP2 });
    }
};

window.adjustReaderPage = async (partnerKey, delta) => {
    const current = partnerKey === 'p1' ? (readingSession.pageP1 || 0) : (readingSession.pageP2 || 0);
    await setReaderPage(partnerKey, current + delta);
};

bindEvent('reading-note-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const page = parseInt(document.getElementById('reading-note-page').value) || 0;
    const text = document.getElementById('reading-note-text').value.trim();
    if (!text) return;
    await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'reading_notes'), {
        bookTitle: readingSession.title || 'Livro Atual', page, text, createdAt: Date.now()
    });
    document.getElementById('reading-note-page').value = '';
    document.getElementById('reading-note-text').value = '';
    showToast("Trecho guardado na leitura! 🔖");
});

window.deleteReadingNote = async (id) => {
    if (userId && confirm("Apagar esta anotação de leitura?")) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'reading_notes', id));
    }
};

function renderReadingUI() {
    const n1 = localStorage.getItem('versatil_name1') || 'Josemar';
    const n2 = localStorage.getItem('versatil_name2') || 'Kiriana';

    if (document.getElementById('reader-label-1')) document.getElementById('reader-label-1').textContent = `👨🏽‍💻 ${n1}`;
    if (document.getElementById('reader-label-2')) document.getElementById('reader-label-2').textContent = `👩🏾‍✈️ ${n2}`;

    const p1 = readingSession.pageP1 || 0;
    const p2 = readingSession.pageP2 || 0;

    if (document.getElementById('reader-page-display-1')) document.getElementById('reader-page-display-1').textContent = p1;
    if (document.getElementById('reader-page-display-2')) document.getElementById('reader-page-display-2').textContent = p2;
    if (document.getElementById('reader-page-input-1')) document.getElementById('reader-page-input-1').value = p1;
    if (document.getElementById('reader-page-input-2')) document.getElementById('reader-page-input-2').value = p2;

    const paceBadge = document.getElementById('reading-pace-badge');
    if (paceBadge) {
        if (p1 === p2) paceBadge.textContent = '🤝 Empatados na mesma página!';
        else if (p1 > p2) paceBadge.textContent = `🚀 ${n1} à frente (+${p1 - p2} pág.)`;
        else paceBadge.textContent = `🚀 ${n2} à frente (+${p2 - p1} pág.)`;
    }

    const titleEl = document.getElementById('reading-active-title');
    const metaEl = document.getElementById('reading-active-meta');
    const extLink = document.getElementById('reading-external-link');
    const viewer = document.getElementById('reading-viewer-container');

    if (readingSession.title && titleEl && metaEl) {
        if (document.getElementById('reading-book-title')) document.getElementById('reading-book-title').value = readingSession.title;
        if (document.getElementById('reading-book-url')) document.getElementById('reading-book-url').value = readingSession.url || '';
        if (document.getElementById('reading-book-total-pages')) document.getElementById('reading-book-total-pages').value = readingSession.totalPages || '';
        titleEl.textContent = `📖 ${readingSession.title}`;
        metaEl.textContent = readingSession.totalPages > 0
            ? `Total: ${readingSession.totalPages} páginas • ${n1}: pág. ${p1} • ${n2}: pág. ${p2}`
            : `${n1}: pág. ${p1} • ${n2}: pág. ${p2}`;
    }

    if (readingSession.url && extLink && viewer) {
        const embedUrl = extractDrivePreviewUrl(readingSession.url);
        extLink.href = readingSession.url;
        extLink.classList.remove('hidden');
        extLink.classList.add('inline-flex');
        viewer.classList.remove('p-6');
        const existingFrame = document.getElementById('reading-iframe');
        if (!existingFrame || existingFrame.getAttribute('src') !== embedUrl) {
            viewer.innerHTML = `<iframe id="reading-iframe" src="${embedUrl}" class="w-full h-full border-0 transition-transform duration-150" allow="autoplay"></iframe>`;
        }
        applyReaderZoomUI();
    } else if (extLink) {
        extLink.classList.add('hidden');
        extLink.classList.remove('inline-flex');
    }
}

function renderReadingNotes() {
    const list = document.getElementById('reading-notes-list');
    if (!list) return;
    if (readingNotes.length === 0) {
        list.innerHTML = `<p class="text-xs text-slate-400 italic">Ainda não há trechos ou comentários salvos neste livro.</p>`;
        return;
    }
    list.innerHTML = readingNotes.map(n => `
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2">
            <div>
                <div class="flex items-center gap-2 text-[10px] font-bold text-violet-600 dark:text-violet-400 mb-1">
                    ${n.page > 0 ? `<span class="bg-violet-100 dark:bg-violet-900/40 px-2 py-0.5 rounded">Pág. ${n.page}</span>` : ''}
                    <span class="text-slate-400">${n.bookTitle || ''}</span>
                </div>
                <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-200">${n.text}</p>
            </div>
            <button onclick="deleteReadingNote('${n.id}')" class="text-slate-300 hover:text-rose-500 shrink-0"><i class="ph-fill ph-trash"></i></button>
        </div>
    `).join('');
}

/* =========================================================================
   CALENDÁRIO DE SKINCARE (60 DIAS EDITÁVEIS + AUTO-PRUNE > 60 DIAS)
   ========================================================================= */
async function cleanupOldSkincare() {
    if (!userId) return;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 60);
    const cutoffStr = cutoff.toISOString().split('T')[0];

    for (const dateKey of Object.keys(skincareSchedule)) {
        if (dateKey < cutoffStr) {
            try {
                await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'skincare_cal', dateKey));
                delete skincareSchedule[dateKey];
            } catch (e) {}
        }
    }
}

function renderSkincareCalendar() {
    const grid = document.getElementById('skincare-calendar-grid');
    if (!grid) return;

    const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const todayStr = getTodayISO();

    const start = new Date();
    start.setDate(start.getDate() - 15);

    let html = '';
    for (let i = 0; i < 60; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const dateStr = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const dow = d.getDay();
        const isFocusDay = (dow === 3 || dow === 6);
        const isToday = (dateStr === todayStr);
        const entry = skincareSchedule[dateStr];
        const hasProducts = entry && ((entry.products && entry.products.length > 0) || entry.notes);
        const isDone = entry && entry.completed;

        let cardStyle = 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200';
        if (isFocusDay) cardStyle = 'bg-emerald-50/80 dark:bg-emerald-900/25 border-emerald-400 dark:border-emerald-600 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-400/50';
        if (hasProducts && !isDone) cardStyle = 'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-400 dark:border-indigo-500 text-indigo-900 dark:text-indigo-200';
        if (isDone) cardStyle = 'bg-emerald-500 text-white border-emerald-600 shadow-sm';

        const prodsPreview = (entry && entry.products && entry.products.length > 0) ? `${entry.products.length} prod.` : (isFocusDay ? '⭐ Foco' : 'Editar');

        html += `
        <button type="button" onclick="openSkincareModal('${dateStr}')" class="p-2 rounded-xl border ${cardStyle} ${isToday ? 'ring-2 ring-amber-500 shadow-md scale-[1.03]' : ''} flex flex-col items-center justify-between text-center transition-all hover:scale-105 min-h-[68px] relative">
            <span class="text-[9px] font-bold uppercase opacity-75">${diasSemana[dow]} ${isToday ? '• Hoje' : ''}</span>
            <span class="text-xs font-extrabold my-0.5">${String(d.getDate()).padStart(2, '0')} ${meses[d.getMonth()]}</span>
            <span class="text-[9px] font-semibold truncate w-full px-0.5 opacity-90">${isDone ? '✓ Feito' : prodsPreview}</span>
        </button>`;
    }
    grid.innerHTML = html;
}

window.openSkincareModal = (dateStr) => {
    selectedSkincareDate = dateStr;
    const [y, m, d] = dateStr.split('-');
    const dateObj = new Date(y, m - 1, d);
    const dow = dateObj.getDay();
    const isFocus = (dow === 3 || dow === 6);

    document.getElementById('skincare-modal-title').textContent = `Rotina de ${formatDate(dateStr)}`;
    document.getElementById('skincare-modal-badge').textContent = isFocus
        ? '⭐ Quarta/Sábado: Dia de Foco Especial em Tratamento de Pele!'
        : '📅 Dia Personalizável: Escolhe os produtos do inventário para este dia.';

    const entry = skincareSchedule[dateStr] || { products: [], notes: '', time: '21:00', completed: false };
    document.getElementById('skincare-modal-notes').value = entry.notes || '';
    document.getElementById('skincare-modal-time').value = entry.time || '21:00';
    document.getElementById('skincare-modal-done').checked = !!entry.completed;

    const prodContainer = document.getElementById('skincare-modal-products');
    if (healthProducts.length === 0) {
        prodContainer.innerHTML = `<p class="text-xs text-slate-400 italic p-2">Nenhum cosmético no inventário ainda. Adiciona produtos ao lado para selecioná-los aqui!</p>`;
    } else {
        prodContainer.innerHTML = healthProducts.map(p => {
            const checked = (entry.products || []).includes(p.nome) ? 'checked' : '';
            return `
            <label class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-emerald-400">
                <div class="flex items-center gap-2.5">
                    <input type="checkbox" value="${p.nome.replace(/"/g, '&quot;')}" ${checked} class="skincare-prod-cb w-4 h-4 accent-emerald-600 rounded">
                    <span class="text-xs font-bold dark:text-white">${p.nome}</span>
                </div>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded ${p.qtd > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}">${p.tipo} • Stock: ${p.qtd}</span>
            </label>`;
        }).join('');
    }

    document.getElementById('skincare-day-modal').classList.remove('hidden');
    document.getElementById('skincare-day-modal').classList.add('flex');
};

window.closeSkincareModal = () => {
    document.getElementById('skincare-day-modal').classList.add('hidden');
    document.getElementById('skincare-day-modal').classList.remove('flex');
};

window.saveSkincareDay = async () => {
    if (!userId || !selectedSkincareDate) return;
    const selectedProds = Array.from(document.querySelectorAll('.skincare-prod-cb:checked')).map(cb => cb.value);
    const notes = document.getElementById('skincare-modal-notes').value.trim();
    const time = document.getElementById('skincare-modal-time').value || '21:00';
    const completed = document.getElementById('skincare-modal-done').checked;

    await setDoc(doc(db, 'artifacts', appId, 'users', userId, 'skincare_cal', selectedSkincareDate), {
        date: selectedSkincareDate, products: selectedProds, notes, time, completed, updatedAt: Date.now()
    });
    closeSkincareModal();
    showToast(`Skincare de ${formatDate(selectedSkincareDate)} guardado! ✨`);
};

window.clearSkincareDay = async () => {
    if (!userId || !selectedSkincareDate) return;
    if (confirm("Deseja limpar os produtos e registos deste dia do calendário?")) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'skincare_cal', selectedSkincareDate));
        closeSkincareModal();
        showToast("Registo do dia removido.", "info");
    }
};

/* =========================================================================
   EXERCÍCIOS FÍSICOS PARTILHADOS & PLANO ALIMENTAR
   ========================================================================= */
window.adicionarTreinoMeta = async () => {
    if (!userId) return;
    const targetDate = document.getElementById('goal-date-filter').value || getTodayISO();
    const exName = document.getElementById('fitness-exercise-name').value.trim() || 'Exercício Físico';
    const exTime = parseInt(document.getElementById('fitness-exercise-time').value) || 45;
    const alarmTime = document.getElementById('fitness-alarm-time').value || '18:30';

    localStorage.setItem('versatil_fitness_alarm', JSON.stringify({ name: exName, duration: exTime, time: alarmTime }));
    const goalText = `🏋🏾 ${exName} (${exTime} min) às ${alarmTime}`;

    await Promise.all([
        addDoc(collection(db, 'artifacts', appId, 'users', userId, 'goals'), { owner: 'josemar', text: goalText, date: targetDate, completed: false, postponements: 0, createdAt: Date.now() }),
        addDoc(collection(db, 'artifacts', appId, 'users', userId, 'goals'), { owner: 'kiriana', text: goalText, date: targetDate, completed: false, postponements: 0, createdAt: Date.now() })
    ]);

    showToast(`Meta "${exName} (${exTime} min)" criada para Josemar & Kiriana! 💪🔥`);
    switchTab('tab-metas');
};

function loadMealPlanForSelectedDate() {
    const mealDateEl = document.getElementById('meal-plan-date');
    if (!mealDateEl) return;
    const dateStr = mealDateEl.value || getTodayISO();
    const plan = mealPlans[dateStr] || {};
    document.getElementById('meal-matabicho-desc').value = plan.matabichoDesc || '';
    document.getElementById('meal-matabicho-time').value = plan.matabichoTime || '07:30';
    document.getElementById('meal-almoco-desc').value = plan.almocoDesc || '';
    document.getElementById('meal-almoco-time').value = plan.almocoTime || '13:00';
    document.getElementById('meal-jantar-desc').value = plan.jantarDesc || '';
    document.getElementById('meal-jantar-time').value = plan.jantarTime || '20:00';
}

bindEvent('meal-plan-date', 'change', loadMealPlanForSelectedDate);

bindEvent('meal-plan-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const dateStr = document.getElementById('meal-plan-date').value || getTodayISO();
    await setDoc(doc(db, 'artifacts', appId, 'users', userId, 'meal_plans', dateStr), {
        date: dateStr,
        matabichoDesc: document.getElementById('meal-matabicho-desc').value.trim(),
        matabichoTime: document.getElementById('meal-matabicho-time').value || '07:30',
        almocoDesc: document.getElementById('meal-almoco-desc').value.trim(),
        almocoTime: document.getElementById('meal-almoco-time').value || '13:00',
        jantarDesc: document.getElementById('meal-jantar-desc').value.trim(),
        jantarTime: document.getElementById('meal-jantar-time').value || '20:00',
        updatedAt: Date.now()
    });
    showToast(`Plano Alimentar de ${formatDate(dateStr)} guardado com alarmes! 🥗⏰`);
});

window.deleteMealPlan = async (dateStr) => {
    if (userId && confirm(`Tem a certeza que deseja apagar o plano alimentar do dia ${formatDate(dateStr)}?`)) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'meal_plans', dateStr));
        showToast("Plano alimentar removido.", "info");
    }
};

function renderUpcomingMeals() {
    const container = document.getElementById('upcoming-meals-list');
    if (!container) return;
    const sortedDates = Object.keys(mealPlans).sort();
    if (sortedDates.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 italic">Nenhum cardápio planeado ainda.</p>`;
        return;
    }
    container.innerHTML = sortedDates.map(d => {
        const m = mealPlans[d];
        return `
        <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
            <div class="truncate pr-2">
                <span class="font-bold text-emerald-600 dark:text-emerald-400 mr-2">${formatDate(d)}:</span>
                <span class="text-slate-600 dark:text-slate-300">☕ ${m.matabichoDesc || '-'} (${m.matabichoTime}) | 🍛 ${m.almocoDesc || '-'} (${m.almocoTime}) | 🌙 ${m.jantarDesc || '-'} (${m.jantarTime})</span>
            </div>
            <button onclick="deleteMealPlan('${d}')" class="text-slate-300 hover:text-rose-500 shrink-0"><i class="ph-fill ph-trash"></i></button>
        </div>`;
    }).join('');
}

const curatedNutritionTips = [
    "🥑 Começar o Matabicho com proteínas (ovos, iogurte natural ou aveia) evita picos de insulina e mantém a energia alta durante todo o turno e estudos!",
    "💧 Beber 1 copo de água morna ou natural 20 minutos antes do Almoço melhora a digestão e a absorção de vitaminas para a pele e cabelo.",
    "🥦 Incluir vegetais verde-escuros e fontes de Ómega-3 no Almoço reduz a inflamação celular e dá brilho natural à pele (efeito Glow no Skincare!).",
    "🌙 Fazer o Jantar pelo menos 2 horas antes de dormir garante um sono profundo reparador e melhora a queima calórica pós-treino.",
    "🍌 Antes do Treino Partilhado (30 a 45 min antes), uma banana com aveia ou café preto dá explosão muscular sem pesar no estômago!",
    "🍊 Alimentos ricos em Vitamina C (laranja, kiwi, pimento) estimulam a produção natural de colagénio, potencializando os cremes de Quarta e Sábado!"
];

window.fetchOnlineNutritionTip = async () => {
    const box = document.getElementById('nutrition-tip-box');
    if (!box) return;
    box.innerHTML = `<span class="animate-pulse">🌐 A procurar dica saudável online...</span>`;
    try {
        const resp = await fetch('https://www.themealdb.com/api/json/v1/1/random.php');
        if (resp.ok) {
            const data = await resp.json();
            const meal = data.meals && data.meals[0];
            const randomTip = curatedNutritionTips[Math.floor(Math.random() * curatedNutritionTips.length)];
            if (meal) {
                box.innerHTML = `<div><p class="mb-2">${randomTip}</p><p class="text-[11px] bg-white/15 px-2.5 py-1 rounded-lg">🍽️ <strong>Inspiração Internacional do Dia:</strong> ${meal.strMeal} (${meal.strArea})</p></div>`;
                return;
            }
        }
    } catch (e) {}
    const fallback = curatedNutritionTips[Math.floor(Math.random() * curatedNutritionTips.length)];
    box.innerHTML = `<p>${fallback}</p>`;
};

/* =========================================================================
   MURAL DE CARINHOS & MENSAGENS FOFAS (FAVORITAS + 7 DIAS) ❤️📌⭐
   ========================================================================= */
function isCarinhoExpired(c) {
    if (c.isFavorite) return false;
    if (c.category === 'importante') return false;
    if (!c.createdAt) return false;
    return (Date.now() - c.createdAt) >= SEVEN_DAYS_MS;
}

function getCarinhoDaysLeft(c) {
    if (c.isFavorite || c.category === 'importante' || !c.createdAt) return null;
    const remainingMs = SEVEN_DAYS_MS - (Date.now() - c.createdAt);
    return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

async function cleanupExpiredCarinhos(list) {
    if (!userId) return;
    for (const item of list) {
        if (isCarinhoExpired(item) && item.id) {
            try { await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'carinhos', item.id)); } catch (e) {}
        }
    }
}

window.toggleFavoriteCarinho = async (id, currentFavState) => {
    if (!userId) return;
    const nextFav = !currentFavState;
    try {
        await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'carinhos', id), {
            isFavorite: nextFav, favoritedAt: nextFav ? Date.now() : null
        });
        showToast(nextFav ? "Guardada nas Mensagens Fofas! 💖⭐" : "Removida das Mensagens Fofas.", nextFav ? "success" : "info");
    } catch (e) { showToast("Não foi possível atualizar a mensagem.", "error"); }
};

window.setCarinhosFilter = (filterKey) => {
    carinhoFilter = filterKey;
    document.querySelectorAll('.carinho-filter-btn').forEach(btn => {
        btn.className = 'carinho-filter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all';
    });
    const activeBtn = document.getElementById(`filter-carinho-${filterKey}`);
    if (activeBtn) activeBtn.className = 'carinho-filter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500 text-white shadow-sm transition-all';
    renderCarinhos();
};

bindEvent('carinho-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const cat = document.querySelector('input[name="carinho-cat"]:checked').value;
    const author = document.getElementById('carinho-author').value;
    const text = document.getElementById('carinho-text').value.trim();
    const isFavEl = document.getElementById('carinho-fav-initial');
    const isFavorite = !!(isFavEl && isFavEl.checked);
    if (!text) return;

    await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'carinhos'), {
        category: cat, author, text, isFavorite, favoritedAt: isFavorite ? Date.now() : null, createdAt: Date.now()
    });
    document.getElementById('carinho-text').value = '';
    if (isFavEl) isFavEl.checked = false;
    showToast(isFavorite ? "Publicada e guardada nas Mensagens Fofas! 💖⭐" : (cat === 'amor' ? "Carinho publicado no mural (válido por 7 dias)! ❤️" : "Lembrete importante fixado! 📌"));
});

window.sendQuickLoveNote = async () => {
    if (!userId) return;
    const msgs = [
        "Só passei aqui para te lembrar que és o amor da minha vida e a minha melhor parceira de negócios! Amo-te! ❤️👑",
        "Não importa a distância ou a correria do dia, o meu coração está sempre contigo. Juntos até ao nosso Alambamento e além! 💍✨",
        "Que orgulho construir a Versátil Trade ao teu lado. És incrível, meu amor! 😉😏❤️",
        "Lembrete urgente do dia: Beber água, sorrir e lembrar que te amo cada segundo mais! 💜🐦"
    ];
    const randomMsg = msgs[Math.floor(Math.random() * msgs.length)];
    const author = document.getElementById('carinho-author').value;
    await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'carinhos'), {
        category: 'amor', author, text: randomMsg, isFavorite: false, createdAt: Date.now()
    });
    showToast("Surpresa romântica enviada (clica na ⭐ se quiseres guardar nas Mensagens Fofas)! ❤️✨");
};

window.deleteCarinho = async (id) => {
    if (userId && confirm("Tem a certeza que deseja apagar este bilhete do mural?")) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'carinhos', id));
    }
};

function renderMensagensFofasSection() {
    const fofasContainer = document.getElementById('mensagens-fofas-list');
    const fofasCount = document.getElementById('mensagens-fofas-count');
    if (!fofasContainer) return;

    const favorites = carinhosList
        .filter(c => !!c.isFavorite)
        .sort((a, b) => (b.favoritedAt || b.createdAt || 0) - (a.favoritedAt || a.createdAt || 0));

    if (fofasCount) fofasCount.textContent = favorites.length;
    if (favorites.length === 0) {
        fofasContainer.innerHTML = `<div class="col-span-full text-center py-4 px-3 rounded-xl border border-dashed border-pink-300/80 dark:border-pink-800/50 text-xs text-pink-700/75 dark:text-pink-300/75">Ainda não há mensagens fofas favoritadas. Clica na estrela <strong>⭐</strong> em qualquer bilhete abaixo para guardar aqui para sempre!</div>`;
        return;
    }

    fofasContainer.innerHTML = favorites.map(c => `
        <div class="p-4 rounded-xl bg-white/90 dark:bg-slate-900/85 border border-pink-200 dark:border-pink-800/60 shadow-sm flex flex-col justify-between gap-2.5">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 text-white">💖 Mensagem Fofa</span>
                <div class="flex items-center gap-1.5">
                    <button type="button" onclick="toggleFavoriteCarinho('${c.id}', true)" title="Remover das Mensagens Fofas" class="text-amber-500 hover:text-slate-400 transition-colors p-0.5"><i class="ph-fill ph-star text-base"></i></button>
                    <button type="button" onclick="deleteCarinho('${c.id}')" title="Apagar bilhete" class="text-slate-400 hover:text-rose-600 transition-colors p-0.5"><i class="ph-fill ph-trash text-sm"></i></button>
                </div>
            </div>
            <p class="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">"${c.text}"</p>
            <div class="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-pink-100 dark:border-pink-900/40">
                <span class="font-bold text-pink-700 dark:text-pink-300">${c.author || 'Parceiro(a)'}</span>
                <span>${new Date(c.createdAt).toLocaleDateString()}</span>
            </div>
        </div>
    `).join('');
}

function renderCarinhos() {
    renderMensagensFofasSection();
    const list = document.getElementById('carinhos-list');
    if (!list) return;

    const filteredList = carinhosList.filter(c => {
        if (carinhoFilter === 'amor') return c.category === 'amor';
        if (carinhoFilter === 'importante') return c.category === 'importante';
        if (carinhoFilter === 'fofas') return !!c.isFavorite;
        return true;
    });

    if (filteredList.length === 0) {
        list.innerHTML = `<div class="col-span-full text-center p-10 border-2 border-dashed border-rose-200 dark:border-slate-700 rounded-2xl text-slate-400"><i class="ph-fill ph-heart text-4xl text-rose-400 mb-2"></i><p class="text-sm font-bold dark:text-white">${carinhosList.length === 0 ? 'O vosso mural ainda está vazio!' : 'Nenhum bilhete neste filtro.'}</p><p class="text-xs">Deixa o primeiro carinho ou lembrete importante ao lado. 😉</p></div>`;
        return;
    }
    list.innerHTML = filteredList.map(c => {
        const isAmor = c.category === 'amor';
        const isFav = !!c.isFavorite;
        const daysLeft = getCarinhoDaysLeft(c);
        const cardBg = isFav
            ? 'bg-gradient-to-br from-pink-50 via-rose-50 to-purple-50 dark:from-pink-900/30 dark:to-purple-900/20 border-pink-300 dark:border-pink-700/70'
            : (isAmor
                ? 'bg-gradient-to-br from-rose-50 to-pink-50 dark:from-rose-900/25 dark:to-pink-900/20 border-rose-200 dark:border-rose-800/50'
                : 'bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-900/25 dark:to-yellow-900/20 border-amber-200 dark:border-amber-800/50');
        const badgeText = isFav ? '💖 Fofa • Guardada' : (isAmor ? `❤️ Amor • ${daysLeft}d restantes` : '📌 Importante • Fixo');
        const badgeClass = isFav ? 'bg-pink-600 text-white' : (isAmor ? 'bg-rose-500 text-white' : 'bg-amber-500 text-white');

        return `
        <div class="p-5 rounded-2xl border ${cardBg} shadow-sm flex flex-col justify-between gap-3 relative group transition-transform hover:-translate-y-0.5">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${badgeClass}">${badgeText}</span>
                <div class="flex items-center gap-1.5">
                    <button type="button" onclick="toggleFavoriteCarinho('${c.id}', ${isFav})" title="${isFav ? 'Remover das Mensagens Fofas' : 'Favoritar nas Mensagens Fofas'}" class="${isFav ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'} transition-colors p-1"><i class="${isFav ? 'ph-fill' : 'ph-bold'} ph-star text-base"></i></button>
                    <button type="button" onclick="deleteCarinho('${c.id}')" title="Apagar bilhete" class="text-slate-400 hover:text-rose-600 transition-colors p-1"><i class="ph-fill ph-trash"></i></button>
                </div>
            </div>
            <p class="text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">"${c.text}"</p>
            <div class="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-black/5 dark:border-white/5">
                <span class="font-bold">${c.author || 'Parceiro(a)'}</span>
                <span>${new Date(c.createdAt).toLocaleDateString()}</span>
            </div>
        </div>`;
    }).join('');
}

/* =========================================================================
   NOTIFICAÇÕES SONORAS & RELATÓRIO PDF MENSAL
   ========================================================================= */
window.playAlarmSound = (forcePlay = false) => {
    if (!soundNotificationsEnabled && !forcePlay) return;
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        const notes = [523.25, 659.25, 783.99, 1046.50, 783.99, 1046.50];
        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.18);
            gain.gain.setValueAtTime(0.22, ctx.currentTime + idx * 0.18);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (idx + 1) * 0.18);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + idx * 0.18);
            osc.stop(ctx.currentTime + (idx + 1) * 0.18);
        });
    } catch (e) {}
};

window.toggleSoundNotifications = () => {
    soundNotificationsEnabled = !soundNotificationsEnabled;
    localStorage.setItem('versatil_sound_enabled', soundNotificationsEnabled ? 'true' : 'false');
    updateSoundToggleUI();
    if (soundNotificationsEnabled) {
        if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
        playAlarmSound(true);
        showToast("Notificações com som ATIVADAS! 🔔🔊");
    } else {
        showToast("Notificações com som silenciadas. 🔕", "info");
    }
};

function updateSoundToggleUI() {
    const icon = document.getElementById('sound-icon');
    const btn = document.getElementById('btn-sound-toggle');
    const statusTxt = document.getElementById('sound-status-text');
    if (!icon || !btn) return;
    if (soundNotificationsEnabled) {
        icon.className = 'ph-fill ph-bell-ringing text-lg';
        btn.textContent = 'Ativo 🔔';
        btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 text-white shadow-sm transition-all';
        if (statusTxt) statusTxt.textContent = 'Ativado para Refeições, Treino e Skincare';
    } else {
        icon.className = 'ph ph-bell-slash text-lg';
        btn.textContent = 'Silenciado 🔕';
        btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all';
        if (statusTxt) statusTxt.textContent = 'Os alarmes sonoros estão desativados';
    }
}

window.dismissAlarmModal = () => {
    const m = document.getElementById('alarm-modal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
};

function triggerAlarmPopup(title, desc) {
    playAlarmSound();
    document.getElementById('alarm-modal-title').textContent = title;
    document.getElementById('alarm-modal-desc').textContent = desc;
    document.getElementById('alarm-modal').classList.remove('hidden');
    document.getElementById('alarm-modal').classList.add('flex');
    if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, { body: desc, icon: 'logo.png' });
    }
}

function checkActivityAlarms() {
    if (!soundNotificationsEnabled || !userId) return;
    const now = new Date();
    const todayStr = getTodayISO();
    const currentHM = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

    const todayMeal = mealPlans[todayStr];
    if (todayMeal) {
        const mealsToCheck = [
            { key: 'matabicho', label: '☕ Hora do Matabicho!', time: todayMeal.matabichoTime, desc: todayMeal.matabichoDesc || 'Bom apetite, Josemar & Kiriana!' },
            { key: 'almoco', label: '🍛 Hora do Almoço!', time: todayMeal.almocoTime, desc: todayMeal.almocoDesc || 'Pausa para nutrir o corpo!' },
            { key: 'jantar', label: '🌙 Hora do Jantar!', time: todayMeal.jantarTime, desc: todayMeal.jantarDesc || 'Refeição leve e descanso!' }
        ];
        mealsToCheck.forEach(m => {
            const cacheKey = `${todayStr}_meal_${m.key}_${m.time}`;
            if (m.time === currentHM && !triggeredAlarmsCache[cacheKey]) {
                triggeredAlarmsCache[cacheKey] = true;
                triggerAlarmPopup(m.label, m.desc);
            }
        });
    }

    const fitStr = localStorage.getItem('versatil_fitness_alarm');
    if (fitStr) {
        try {
            const fit = JSON.parse(fitStr);
            const cacheKey = `${todayStr}_fit_${fit.time}`;
            if (fit.time === currentHM && !triggeredAlarmsCache[cacheKey]) {
                triggeredAlarmsCache[cacheKey] = true;
                triggerAlarmPopup('🏋🏾 Hora do Treino do Casal!', `${fit.name} (${fit.duration} min) — Vamos cumprir a meta de hoje!`);
            }
        } catch (e) {}
    }

    const todaySkin = skincareSchedule[todayStr];
    if (todaySkin && todaySkin.time && !todaySkin.completed) {
        const cacheKey = `${todayStr}_skin_${todaySkin.time}`;
        if (todaySkin.time === currentHM && !triggeredAlarmsCache[cacheKey]) {
            triggeredAlarmsCache[cacheKey] = true;
            const prods = (todaySkin.products && todaySkin.products.length > 0) ? todaySkin.products.join(', ') : 'Rotina de cuidados com a pele';
            triggerAlarmPopup('✨ Hora do Skincare!', `Produtos de hoje: ${prods}`);
        }
    }
}

function checkMonthlyReportBanner() {
    const now = new Date();
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    if (now.getDate() >= (lastDayOfMonth - 4) || now.getDate() === 1) {
        const banner = document.getElementById('monthly-report-banner');
        if (banner) { banner.classList.remove('hidden'); banner.classList.add('flex'); }
    }
}

window.generateMonthlyPDF = async () => {
    showToast("A gerar o Relatório Mensal em PDF... 📄", "info");
    const now = new Date();
    const mesAno = now.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
    const n1 = localStorage.getItem('versatil_name1') || 'Josemar';
    const n2 = localStorage.getItem('versatil_name2') || 'Kiriana';

    let totalEntradas = 0, totalSaidas = 0, totalDizimo = 0;
    cofreRecords.forEach(r => {
        if (r.type === 'entrada') { totalEntradas += r.amount; if (r.applyTithe) totalDizimo += r.titheValue; }
        else { totalSaidas += r.amount; }
    });
    const saldoCaixa = totalEntradas - totalSaidas - totalDizimo;

    const pedidosEntregues = pedidos.filter(p => p.status === 'entregue');
    const pedidosPendentes = pedidos.filter(p => p.status !== 'entregue');
    const totalVendasPedidos = pedidosEntregues.reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);

    const metasConcluidas = goals.filter(g => g.completed).length;
    const metasTotal = goals.length;
    const taxaMetas = metasTotal > 0 ? Math.round((metasConcluidas / metasTotal) * 100) : 0;

    const diasSkincare = Object.values(skincareSchedule);
    const skincareFeitos = diasSkincare.filter(s => s.completed).length;

    const wrapper = document.getElementById('pdf-render-wrapper');
    wrapper.innerHTML = `
        <div style="font-family: 'Inter', sans-serif; color: #1e293b; padding: 20px;">
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 3px solid #4f46e5; padding-bottom: 16px; margin-bottom: 24px;">
                <div>
                    <h1 style="font-size: 24px; font-weight: 800; color: #4f46e5; margin: 0;">VERSÁTIL TRADE — RELATÓRIO GERAL MENSAL</h1>
                    <p style="font-size: 12px; color: #64748b; margin: 4px 0 0 0;">Gestão Executiva & Bem-Estar • Sócios: <strong>${n1} & ${n2}</strong></p>
                </div>
                <div style="text-align:right;">
                    <span style="background:#eef2ff; color:#4338ca; padding:6px 12px; border-radius:8px; font-size:12px; font-weight:700; text-transform:capitalize;">${mesAno}</span>
                    <p style="font-size:10px; color:#94a3b8; margin-top:4px;">Emitido em ${now.toLocaleDateString('pt-PT')}</p>
                </div>
            </div>

            <h2 style="font-size:15px; font-weight:700; color:#0f172a; margin-bottom:10px;">1. Resumo de Desempenho Financeiro (Cofre & Dízimo)</h2>
            <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:10px; margin-bottom:16px;">
                <div style="padding:12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px;">
                    <div style="font-size:10px; color:#64748b; font-weight:700;">ENTRADAS TOTAIS</div>
                    <div style="font-size:15px; font-weight:800; color:#059669; margin-top:4px;">+${formatKz(totalEntradas)}</div>
                </div>
                <div style="padding:12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px;">
                    <div style="font-size:10px; color:#64748b; font-weight:700;">SAÍDAS TOTAIS</div>
                    <div style="font-size:15px; font-weight:800; color:#e11d48; margin-top:4px;">-${formatKz(totalSaidas)}</div>
                </div>
                <div style="padding:12px; background:#fffbeb; border:1px solid #fde68a; border-radius:10px;">
                    <div style="font-size:10px; color:#b45309; font-weight:700;">DÍZIMO (10%)</div>
                    <div style="font-size:15px; font-weight:800; color:#d97706; margin-top:4px;">${formatKz(totalDizimo)}</div>
                </div>
                <div style="padding:12px; background:#eef2ff; border:1px solid #c7d2fe; border-radius:10px;">
                    <div style="font-size:10px; color:#4338ca; font-weight:700;">SALDO REAL EM CAIXA</div>
                    <div style="font-size:15px; font-weight:800; color:#4f46e5; margin-top:4px;">${formatKz(saldoCaixa)}</div>
                </div>
            </div>

            <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:24px;">
                <thead>
                    <tr style="background:#f1f5f9; text-align:left;">
                        <th style="padding:8px; border:1px solid #cbd5e1;">Data</th>
                        <th style="padding:8px; border:1px solid #cbd5e1;">Tipo</th>
                        <th style="padding:8px; border:1px solid #cbd5e1;">Descrição da Movimentação</th>
                        <th style="padding:8px; border:1px solid #cbd5e1; text-align:right;">Valor</th>
                    </tr>
                </thead>
                <tbody>
                    ${cofreRecords.slice(0, 15).map(r => `
                        <tr>
                            <td style="padding:6px 8px; border:1px solid #e2e8f0;">${new Date(r.createdAt).toLocaleDateString('pt-PT')}</td>
                            <td style="padding:6px 8px; border:1px solid #e2e8f0; font-weight:700; color:${r.type === 'entrada' ? '#059669' : '#e11d48'}; text-transform:uppercase;">${r.type}</td>
                            <td style="padding:6px 8px; border:1px solid #e2e8f0;">${r.desc}</td>
                            <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:right; font-weight:700;">${r.type === 'entrada' ? '+' : '-'}${formatKz(r.amount)}</td>
                        </tr>
                    `).join('') || `<tr><td colspan="4" style="padding:10px; text-align:center; color:#94a3b8;">Sem movimentações registadas.</td></tr>`}
                </tbody>
            </table>

            <h2 style="font-size:15px; font-weight:700; color:#0f172a; margin-bottom:8px;">2. Desempenho de Vendas & Pedidos</h2>
            <p style="font-size:11px; color:#475569; margin-bottom:16px;">Pedidos Entregues: <strong>${pedidosEntregues.length}</strong> (Total faturado: <strong>${formatKz(totalVendasPedidos)}</strong>) | Pedidos em Curso/Pendentes: <strong>${pedidosPendentes.length}</strong></p>

            <h2 style="font-size:15px; font-weight:700; color:#0f172a; margin-bottom:8px;">3. Desempenho de Metas (${n1} & ${n2})</h2>
            <p style="font-size:11px; color:#475569; margin-bottom:16px;">Metas Concluídas: <strong>${metasConcluidas} de ${metasTotal}</strong> (${taxaMetas}% de taxa de execução).</p>

            <h2 style="font-size:15px; font-weight:700; color:#0f172a; margin-bottom:8px;">4. Rotina de Skincare (60 Dias) & Inventário de Cosméticos</h2>
            <p style="font-size:11px; color:#475569; margin-bottom:10px;">Sessões de Skincare Concluídas: <strong>${skincareFeitos}</strong> | Dias Planeados: <strong>${diasSkincare.length}</strong> | Produtos em Inventário: <strong>${healthProducts.length}</strong> (Em falta: <strong>${healthProducts.filter(p => p.qtd === 0).length}</strong>)</p>
        </div>
    `;

    const opt = {
        margin: 0.3,
        filename: `Relatorio_Mensal_Versatil_Trade_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
    };

    try {
        await html2pdf().set(opt).from(wrapper).save();
        showToast("Relatório PDF transferido com sucesso! 📊✅");
    } catch (e) { showToast("Erro ao gerar PDF.", "error"); }
};

/* =========================================================================
   INVENTÁRIO DE SAÚDE & ALAMBAMENTO
   ========================================================================= */
bindEvent('health-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    try {
        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'health_inv'), {
            nome: document.getElementById('health-nome').value,
            tipo: document.getElementById('health-tipo').value,
            qtd: parseInt(document.getElementById('health-qtd').value) || 0,
            createdAt: Date.now()
        });
        e.target.reset();
        showToast("Produto Adicionado!");
    } catch (er) {}
});

window.updateHealthQtd = async (id, delta) => {
    if (!userId) return;
    const prod = healthProducts.find(p => p.id === id);
    if (!prod) return;
    let newQtd = Math.max(0, (prod.qtd || 0) + delta);
    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'health_inv', id), { qtd: newQtd });
};

window.deleteHealthProduct = async (id) => {
    if (userId && confirm("Tem a certeza que deseja eliminar este produto do inventário?")) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'health_inv', id));
    }
};

function renderHealthInventory() {
    const listEl = document.getElementById('health-inventory-list');
    if (!listEl) return;
    if (healthProducts.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Nenhum produto adicionado.</p>`;
        return;
    }

    listEl.innerHTML = healthProducts.map(p => {
        const isZero = p.qtd === 0;
        let icon = p.tipo === 'Cabelo' ? 'ph-scissors' : (p.tipo === 'Corpo' ? 'ph-drop' : 'ph-sparkle');
        return `
        <div class="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border ${isZero ? 'border-rose-300 dark:border-rose-800/50 bg-rose-50/50 dark:bg-rose-900/10' : 'border-slate-200 dark:border-slate-700'} shadow-sm group">
            <div class="flex flex-col min-w-0 flex-1">
                <div class="flex items-center gap-2">
                    <i class="ph-fill ${icon} ${isZero ? 'text-rose-400' : 'text-slate-400'} text-sm shrink-0"></i>
                    <span class="text-sm font-bold dark:text-white truncate pr-2 ${isZero ? 'text-rose-700 dark:text-rose-300' : ''}">${p.nome}</span>
                </div>
                <div class="flex items-center gap-2 mt-0.5">
                    <span class="text-[10px] uppercase font-bold text-slate-400">${p.tipo}</span>
                    ${isZero ? `<span class="text-[9px] bg-rose-100 text-rose-600 px-1.5 py-0.5 rounded font-bold uppercase animate-pulse">⚠️ Reposição</span>` : ''}
                </div>
            </div>
            <div class="flex items-center gap-3 shrink-0 ml-2">
                <div class="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                    <button onclick="updateHealthQtd('${p.id}', -1)" class="w-6 h-6 rounded flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"><i class="ph-bold ph-minus"></i></button>
                    <span class="w-6 text-center text-xs font-bold dark:text-white">${p.qtd}</span>
                    <button onclick="updateHealthQtd('${p.id}', 1)" class="w-6 h-6 rounded flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"><i class="ph-bold ph-plus"></i></button>
                </div>
                <button onclick="deleteHealthProduct('${p.id}')" class="text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity p-1"><i class="ph-fill ph-trash"></i></button>
            </div>
        </div>`;
    }).join('');
}

const alambItens = [
    { id: 'p1', cat: 'Família do Pai', nome: 'Fatos completos originais (tam. 48 e 50)', max: 2 },
    { id: 'p2', cat: 'Família do Pai', nome: 'Pares de meias', max: 2 },
    { id: 'p3', cat: 'Família do Pai', nome: 'Pares de sapatos (tam. 42 e 43)', max: 2 },
    { id: 'p4', cat: 'Família do Pai', nome: 'Garrafas de Amarula', max: 2 },
    { id: 'p5', cat: 'Família do Pai', nome: 'Gravatas', max: 2 },
    { id: 'p6', cat: 'Família do Pai', nome: 'Camisas mangas compridas (XL e XXL)', max: 2 },
    { id: 'p7', cat: 'Família do Pai', nome: 'Cobertores de luxo (Leopardo)', max: 2 },
    { id: 'p8', cat: 'Família do Pai', nome: 'Gerador de 3 KVA', max: 1 },
    { id: 'b1', cat: 'Bebidas', nome: 'Grades de cerveja', max: 10 },
    { id: 'b2', cat: 'Bebidas', nome: 'Grades de gasosa', max: 10 },
    { id: 'b3', cat: 'Bebidas', nome: 'Garrafas de whisky', max: 2 },
    { id: 'b4', cat: 'Bebidas', nome: 'Garrafões de vinho', max: 2 },
    { id: 'b5', cat: 'Bebidas', nome: 'Garrafas de champanhe', max: 1 },
    { id: 'b6', cat: 'Bebidas', nome: 'Litros de nsamba (Maruvu)', max: 10 },
    { id: 'b7', cat: 'Bebidas', nome: 'Copo de makasu (cola)', max: 1 },
    { id: 'm1', cat: 'Família da Mãe', nome: 'Panos do Congo (super wax)', max: 2 },
    { id: 'm2', cat: 'Família da Mãe', nome: 'Lenços de cabeça', max: 3 },
    { id: 'm3', cat: 'Família da Mãe', nome: 'Pares de chinelos (tam. 39 e 40)', max: 2 },
    { id: 'm4', cat: 'Família da Mãe', nome: 'Pares de brincos de ouro', max: 2 },
    { id: 'm5', cat: 'Família da Mãe', nome: 'Anel de noivado', max: 1 },
    { id: 'm6', cat: 'Família da Mãe', nome: 'Fios de ouro', max: 2 },
    { id: 'm7', cat: 'Família da Mãe', nome: 'Cabrito', max: 1 },
    { id: 'm8', cat: 'Família da Mãe', nome: 'Marmita grande', max: 1 },
    { id: 'm9', cat: 'Família da Mãe', nome: 'Panelas grandes (Ma famille)', max: 2 },
    { id: 'm10', cat: 'Família da Mãe', nome: 'Sacos de açúcar', max: 4 },
    { id: 'm11', cat: 'Família da Mãe', nome: 'Saco de sal', max: 1 },
    { id: 'm12', cat: 'Família da Mãe', nome: 'Conj. chá, café, fósforos e cigarros', max: 5 },
    { id: 'v1', cat: 'Dote e Valores', nome: 'Dólares (Dote)', max: 500, step: 50 },
    { id: 'v2', cat: 'Dote e Valores', nome: 'Kz (Valor do Alambamento)', max: 200000, step: 10000 }
];

window.updateAlambamentoInput = async (id, val, max) => {
    if (!userId) return;
    let num = Math.min(max, Math.max(0, parseInt(val) || 0));
    await setDoc(doc(db, 'artifacts', appId, 'users', userId, 'alambamento', 'status'), { qtd: { ...alambamentoQtd, [id]: num } }, { merge: true });
};

window.updateAlambamentoBtn = async (id, delta, max) => {
    if (!userId) return;
    let current = parseInt(alambamentoQtd[id] || 0);
    let num = Math.min(max, Math.max(0, current + delta));
    if (num === current) return;
    await setDoc(doc(db, 'artifacts', appId, 'users', userId, 'alambamento', 'status'), { qtd: { ...alambamentoQtd, [id]: num } }, { merge: true });
};

function renderAlambamento() {
    const containerEl = document.getElementById('alamb-container');
    if (!containerEl) return;
    let sumRatio = 0;
    const categorias = ['Família do Pai', 'Família da Mãe', 'Bebidas', 'Dote e Valores'];
    let html = '';

    categorias.forEach(cat => {
        const itensCat = alambItens.filter(i => i.cat === cat);
        html += `
        <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
            <h3 class="font-bold text-slate-800 dark:text-white p-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50">${cat}</h3>
            <div class="p-4 space-y-4">
                ${itensCat.map(item => {
                    let curr = parseInt(alambamentoQtd[item.id] || 0);
                    sumRatio += (curr / item.max);
                    return `
                    <div class="flex flex-col gap-1">
                        <span class="text-sm font-medium text-slate-700 dark:text-slate-200">${item.nome}</span>
                        <div class="flex items-center justify-between w-full mt-1">
                            <span class="text-xs font-bold text-slate-400 w-24">${curr} / ${item.max}</span>
                            <div class="flex items-center gap-1 bg-slate-50 dark:bg-slate-900/50 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                                <button onclick="updateAlambamentoBtn('${item.id}', -${item.step || 1}, ${item.max})" class="w-8 h-8 rounded-md bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 shadow-sm border border-slate-200 dark:border-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors flex items-center justify-center shrink-0"><i class="ph-bold ph-minus"></i></button>
                                <input type="number" onchange="updateAlambamentoInput('${item.id}', this.value, ${item.max})" value="${curr}" min="0" max="${item.max}" class="w-16 text-center bg-transparent border-none text-sm font-bold p-0 outline-none text-slate-800 dark:text-white remove-arrow" />
                                <button onclick="updateAlambamentoBtn('${item.id}', ${item.step || 1}, ${item.max})" class="w-8 h-8 rounded-md bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 shadow-sm border border-slate-200 dark:border-slate-600 hover:bg-emerald-50 hover:text-emerald-600 transition-colors flex items-center justify-center shrink-0"><i class="ph-bold ph-plus"></i></button>
                            </div>
                        </div>
                        <div class="w-full bg-slate-100 dark:bg-slate-700/50 h-1.5 rounded-full mt-1"><div class="bg-gold-500 h-1.5 rounded-full transition-all duration-300" style="width: ${(curr / item.max) * 100}%"></div></div>
                    </div>`;
                }).join('')}
            </div>
        </div>`;
    });

    const percent = Math.round((sumRatio / alambItens.length) * 100) || 0;
    if (document.getElementById('alamb-progress-bar')) document.getElementById('alamb-progress-bar').style.width = `${percent}%`;
    if (document.getElementById('alamb-percent')) document.getElementById('alamb-percent').textContent = `${percent}%`;
    containerEl.innerHTML = html;
}

/* =========================================================================
   PEDIDOS, CALCULADORA & COFRE
   ========================================================================= */
bindEvent('pedido-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    try {
        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'pedidos'), {
            cliente: document.getElementById('pedido-cliente').value,
            produto: document.getElementById('pedido-produto').value,
            custo: parseFloat(document.getElementById('pedido-custo').value) || 0,
            valor: parseFloat(document.getElementById('pedido-valor').value) || 0,
            dataEntrega: document.getElementById('pedido-data').value || '',
            local: document.getElementById('pedido-local').value || '',
            status: 'pendente', faturado: false, createdAt: Date.now()
        });
        e.target.reset();
        showToast("Pedido Adicionado! 📦");
    } catch (er) {}
});

window.updatePedidoStatus = async (id, newStatus) => {
    if (!userId) return;
    const pedido = pedidos.find(p => p.id === id);
    if (!pedido) return;
    let updates = { status: newStatus };
    if (newStatus === 'entregue' && !pedido.faturado && parseFloat(pedido.valor) > 0) {
        updates.faturado = true;
        const valorVenda = parseFloat(pedido.valor) || 0;
        const custoCompra = parseFloat(pedido.custo) || 0;
        const lucro = custoCompra > 0 ? Math.max(0, valorVenda - custoCompra) : valorVenda;
        const dizimo = lucro * 0.1;

        const descCofre = custoCompra > 0
            ? `Venda: ${pedido.produto} (${pedido.cliente}) • Compra: ${formatKz(custoCompra)} | Lucro: ${formatKz(lucro)}`
            : `Venda: ${pedido.produto} (${pedido.cliente})`;

        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'cofre'), {
            type: 'entrada',
            amount: valorVenda,
            desc: descCofre,
            applyTithe: lucro > 0,
            titheValue: dizimo,
            createdAt: Date.now()
        });

        showToast(
            custoCompra > 0
                ? `Entregue! Lucro: ${formatKz(lucro)} • Dízimo (10%): ${formatKz(dizimo)} ✅`
                : "Entregue! Valor creditado no Cofre c/ Dízimo."
        );
    }
    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'pedidos', id), updates);
};

window.deletePedido = async (id) => {
    if (userId && confirm("Tem a certeza que deseja eliminar este pedido?")) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'pedidos', id));
    }
};

function renderPedidos() {
    const colPendente = document.getElementById('col-pendente');
    const colPrep = document.getElementById('col-preparacao');
    const colEntregue = document.getElementById('col-entregue');
    if (!colPendente || !colPrep || !colEntregue) return;
    const cols = { pendente: [], preparacao: [], entregue: [] };
    pedidos.forEach(p => { cols[cols[p.status] ? p.status : 'pendente'].push(p); });
    if (document.getElementById('count-pendente')) document.getElementById('count-pendente').textContent = cols.pendente.length;
    if (document.getElementById('count-preparacao')) document.getElementById('count-preparacao').textContent = cols.preparacao.length;
    if (document.getElementById('count-entregue')) document.getElementById('count-entregue').textContent = cols.entregue.length;

    const mc = (p) => {
        const statusAtual = cols[p.status] ? p.status : 'pendente';
        const venda = parseFloat(p.valor) || 0;
        const custo = parseFloat(p.custo) || 0;
        const lucro = custo > 0 ? Math.max(0, venda - custo) : 0;
        const dizimoPrev = lucro * 0.1;

        return `
        <div class="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 rounded-xl shadow-sm relative group">
            <div class="flex justify-between items-start mb-2">
                <div class="max-w-[65%]">
                    <p class="font-bold text-sm dark:text-white truncate" title="${p.cliente || ''}">${p.cliente || 'Cliente'}</p>
                    <p class="text-xs text-slate-500 mt-0.5 truncate"><i class="ph-fill ph-tag"></i> ${p.produto || ''}</p>
                </div>
                ${venda > 0 ? `<span class="font-bold text-indigo-600 dark:text-indigo-400 text-sm whitespace-nowrap">${formatKz(venda)}</span>` : ''}
            </div>
            ${custo > 0 ? `
            <div class="flex flex-wrap items-center justify-between gap-1 text-[10px] bg-emerald-50/70 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 rounded-lg border border-emerald-200/60 dark:border-emerald-800/40 mb-2">
                <span>Compra: <strong>${formatKz(custo)}</strong></span>
                <span>Lucro: <strong>${formatKz(lucro)}</strong></span>
                <span class="text-amber-600 dark:text-amber-400">Dízimo: <strong>${formatKz(dizimoPrev)}</strong></span>
            </div>` : ''}
            ${(p.local || p.dataEntrega) ? `
            <div class="flex flex-col gap-1 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700 mb-1">
                ${p.local ? `<p class="flex items-start gap-1"><i class="ph-bold ph-map-pin mt-0.5"></i> <span class="break-words">${p.local}</span></p>` : ''}
                ${p.dataEntrega ? `<p class="flex items-center gap-1"><i class="ph-bold ph-calendar"></i> ${formatDate(p.dataEntrega)}</p>` : ''}
            </div>` : ''}
            <div class="flex justify-between items-center mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                <div class="flex gap-2">
                    ${statusAtual !== 'pendente' ? `<button onclick="updatePedidoStatus('${p.id}', '${statusAtual === 'entregue' ? 'preparacao' : 'pendente'}')" class="text-xs bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-600"><i class="ph-bold ph-arrow-left"></i></button>` : '<div></div>'}
                    ${statusAtual !== 'entregue' ? `<button onclick="updatePedidoStatus('${p.id}', '${statusAtual === 'pendente' ? 'preparacao' : 'entregue'}')" class="text-xs bg-indigo-100 dark:bg-indigo-900/50 px-2 py-1 rounded text-indigo-600 hover:bg-indigo-200 dark:hover:bg-indigo-900">Mover <i class="ph-bold ph-arrow-right"></i></button>` : ''}
                </div>
                <button onclick="deletePedido('${p.id}')" class="text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"><i class="ph-fill ph-trash text-lg"></i></button>
            </div>
        </div>`;
    };
    colPendente.innerHTML = cols.pendente.map(mc).join('') || '<p class="text-xs text-slate-400 text-center py-4">Vazio</p>';
    colPrep.innerHTML = cols.preparacao.map(mc).join('') || '<p class="text-xs text-slate-400 text-center py-4">Vazio</p>';
    colEntregue.innerHTML = cols.entregue.map(mc).join('') || '<p class="text-xs text-slate-400 text-center py-4">Vazio</p>';
}


const calcInputs = document.querySelectorAll('.calc-input');
const [loteValor, loteQtd, freteTotalInput, marketingTotalInput, custoUnidade, freteUnitInput, marketingUnitInput, embalagemInput, margemInput] = ['calc-lote-valor', 'calc-lote-qtd', 'calc-frete-total', 'calc-marketing-total', 'calc-custo', 'calc-frete', 'calc-outros', 'calc-embalagem', 'calc-margem'].map(id => document.getElementById(id));

function loadCalcState() {
    const stateStr = localStorage.getItem('versatil_calc_state');
    if (stateStr && loteValor) {
        const s = JSON.parse(stateStr);
        loteValor.value = s.loteValor || '';
        loteQtd.value = s.loteQtd || '';
        freteTotalInput.value = s.freteTotal || '';
        marketingTotalInput.value = s.marketingTotal || '';
        custoUnidade.value = s.custo || '';
        embalagemInput.value = s.embalagem || '';
        freteUnitInput.value = s.freteUnit || '';
        marketingUnitInput.value = s.marketingUnit || '';
        margemInput.value = s.margem || '';
        calcularPrecificacao();
    }
}

function calcularLoteRateio() {
    if (!loteValor) return;
    const val = parseFloat(loteValor.value) || 0, qtd = parseInt(loteQtd.value) || 0, frete = parseFloat(freteTotalInput.value) || 0, mkt = parseFloat(marketingTotalInput.value) || 0;
    if (qtd > 0) {
        if (val > 0) custoUnidade.value = (val / qtd).toFixed(2);
        freteUnitInput.value = frete > 0 ? (frete / qtd).toFixed(2) : '0';
        marketingUnitInput.value = mkt > 0 ? (mkt / qtd).toFixed(2) : '0';
    }
    calcularPrecificacao();
}

function calcularPrecificacao() {
    if (!custoUnidade) return;
    const custoTotal = (parseFloat(custoUnidade.value) || 0) + (parseFloat(embalagemInput.value) || 0) + (parseFloat(freteUnitInput.value) || 0) + (parseFloat(marketingUnitInput.value) || 0);
    const lucro = custoTotal * ((parseFloat(margemInput.value) || 0) / 100);
    document.getElementById('res-custo-total').textContent = formatKz(custoTotal);
    document.getElementById('res-lucro').textContent = formatKz(lucro);
    document.getElementById('res-preco-venda').textContent = formatKz(custoTotal + lucro);
    localStorage.setItem('versatil_calc_state', JSON.stringify({
        loteValor: loteValor.value, loteQtd: loteQtd.value, freteTotal: freteTotalInput.value,
        marketingTotal: marketingTotalInput.value, custo: custoUnidade.value, embalagem: embalagemInput.value,
        freteUnit: freteUnitInput.value, marketingUnit: marketingUnitInput.value, margem: margemInput.value
    }));
}

[loteValor, loteQtd, freteTotalInput, marketingTotalInput].forEach(el => { if (el) el.addEventListener('input', calcularLoteRateio); });
calcInputs.forEach(input => input.addEventListener('input', calcularPrecificacao));

window.clearCalculator = () => {
    calcInputs.forEach(input => input.value = '');
    [loteValor, loteQtd, freteTotalInput, marketingTotalInput].forEach(el => { if (el) el.value = ''; });
    calcularPrecificacao();
    localStorage.removeItem('versatil_calc_state');
    showToast("Calculadora limpa!");
};

bindEvent('cofre-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const t = document.querySelector('input[name="cofre-type"]:checked').value;
    const a = parseFloat(document.getElementById('cofre-amount').value);
    const c = document.getElementById('cofre-dizimo-check').checked && t === 'entrada';
    try {
        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'cofre'), {
            type: t, amount: a, desc: document.getElementById('cofre-desc').value.trim(), applyTithe: c, titheValue: c ? (a * 0.1) : 0, createdAt: Date.now()
        });
        e.target.reset();
        showToast("Registado!");
    } catch (er) {}
});

window.deleteCofreRecord = async (id) => {
    if (userId && confirm("Tem a certeza que deseja eliminar esta movimentação do Cofre?")) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'cofre', id));
    }
};

function renderCofre() {
    const listEl = document.getElementById('cofre-list');
    if (!listEl) return;
    if (cofreRecords.length === 0) {
        listEl.innerHTML = '';
        document.getElementById('cofre-empty').classList.remove('hidden');
        return;
    }
    document.getElementById('cofre-empty').classList.add('hidden');
    listEl.innerHTML = cofreRecords.map(r => `<div class="flex justify-between items-center p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm"><div><div class="flex gap-2 mb-1"><span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.type === 'entrada' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${r.type}</span><span class="text-xs text-slate-400">${new Date(r.createdAt).toLocaleDateString()}</span></div><p class="font-bold text-sm dark:text-white">${r.desc}</p>${r.applyTithe ? `<p class="text-[10px] text-amber-500 font-medium mt-1"><i class="ph-fill ph-hands-praying"></i> Dízimo (10% s/ lucro): ${formatKz(r.titheValue)}</p>` : ''}</div><div class="flex items-center gap-3"><span class="font-bold ${r.type === 'entrada' ? 'text-emerald-600' : 'text-rose-600'}">${r.type === 'entrada' ? '+' : '-'}${formatKz(r.amount)}</span><button onclick="deleteCofreRecord('${r.id}')" class="text-slate-300 hover:text-rose-500"><i class="ph-fill ph-trash"></i></button></div></div>`).join('');
}

/* =========================================================================
   PERFIS DE DEVEDORES, SEPARADOR EM ABERTO/LIQUIDADOS, BÓNUS PAGO & JUROS PROPORCIONAIS (V5.0)
   ========================================================================= */
function generateDebtShareToken() {
    return `vt_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 6)}`;
}

function buildDebtorProfileUrl(profileId, token) {
    const baseDir = window.location.href.split('?')[0].replace(/[^/]*$/, '');
    return `${baseDir}devedor.html?profileId=${encodeURIComponent(profileId)}&t=${encodeURIComponent(token)}`;
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
    }
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.focus();
    helper.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(helper);
    return ok;
}

function getDebtsForProfile(profileId) {
    const profile = debtorProfiles.find(p => p.id === profileId);
    if (!profile) return [];
    const normProfileName = (profile.name || '').trim().toLowerCase();
    return records.filter(r => {
        if (r.profileId === profileId) return true;
        if (!r.profileId && normProfileName && (r.name || '').trim().toLowerCase() === normProfileName) return true;
        return false;
    });
}

function isProfileFullyPaid(profileId) {
    const pDebts = getDebtsForProfile(profileId);
    return pDebts.length > 0 && pDebts.every(d => !!d.isPaid);
}

function getProfileBonusSummary(profile) {
    if (!profile) return { rate: 0, totalEarned: 0, paid: 0, pending: 0 };
    const rate = parseFloat(profile.bonusRate) || 0;
    const pDebts = getDebtsForProfile(profile.id);
    let totalEarned = 0;
    pDebts.forEach(rec => {
        if (rec.category === 'amigo' || (rec.type || 'receber') !== 'receber' || rate <= 0) return;
        const calc = getDynamicAmount(rec);
        totalEarned += Math.max(0, calc.totalInterest) * (rate / 100);
    });
    const paid = Math.max(0, parseFloat(profile.bonusPaidAmount) || 0);
    const pending = Math.max(0, totalEarned - paid);
    return { rate, totalEarned, paid, pending };
}

window.setProfileListFilter = (filterKey) => {
    profileListFilter = filterKey;
    if (selectedProfileId) {
        const isPaid = isProfileFullyPaid(selectedProfileId);
        if ((filterKey === 'open' && isPaid) || (filterKey === 'paid' && !isPaid)) {
            selectedProfileId = null;
        }
    }
    renderDebtorProfilesUI();
    renderDebtsList();
};

async function syncPublicDebtorProfile(profile) {
    if (!userId || !profile || !profile.id) return;
    const token = profile.shareToken || generateDebtShareToken();
    const profileDebts = getDebtsForProfile(profile.id);
    const bonusRate = parseFloat(profile.bonusRate) || 0;
    const bonusPaidAmount = Math.max(0, parseFloat(profile.bonusPaidAmount) || 0);

    let totalOpen = 0, totalPaid = 0, totalProfit = 0, totalInterestOnly = 0;
    const items = profileDebts.map(rec => {
        const calc = getDynamicAmount(rec);
        const finalAmt = calc.currentAmount;
        const profitAmt = Math.max(0, finalAmt - calc.base);
        const interestAmt = Math.max(0, calc.totalInterest);
        totalProfit += profitAmt;
        totalInterestOnly += interestAmt;
        if (rec.isPaid) totalPaid += finalAmt;
        else if ((rec.type || 'receber') === 'receber') totalOpen += finalAmt;

        return {
            id: rec.id,
            name: rec.name || profile.name,
            type: rec.type || 'receber',
            category: rec.category || profile.category || 'negocio',
            baseAmount: calc.base,
            interestRate: parseFloat(rec.interest) || 0,
            interestAmount: interestAmt,
            penaltyRate: calc.penaltyRate,
            penaltyAmount: Math.max(0, calc.penalty),
            waivedPenaltyPct: calc.waivedPenaltyPct || 0,
            waivedPenaltyKz: calc.waivedPenaltyKz || 0,
            lateWeeks: calc.lateInfo.w || 0,
            isLate: !!calc.lateInfo.isLate,
            profitAmount: profitAmt,
            finalAmount: finalAmt,
            durationWeeks: calc.contractWeeks,
            chargedWeeks: calc.chargedWeeks,
            paidWeeks: rec.paidWeeks !== undefined ? rec.paidWeeks : null,
            paidDate: rec.paidDate || '',
            startDate: rec.startDate || '',
            endDate: rec.endDate || '',
            isPaid: !!rec.isPaid
        };
    });

    const bonusAmount = totalInterestOnly * (bonusRate / 100);
    const bonusPendingAmount = Math.max(0, bonusAmount - bonusPaidAmount);

    await setDoc(doc(db, 'artifacts', appId, 'public_debtor_profiles', profile.id), {
        profileId: profile.id,
        ownerUid: userId,
        shareToken: token,
        debtorName: profile.name,
        category: profile.category || 'negocio',
        bonusRate,
        bonusAmount,
        bonusPaidAmount,
        bonusPendingAmount,
        totalOpen,
        totalPaid,
        totalProfit,
        totalInterestOnly,
        debtsCount: items.length,
        debts: items,
        updatedAt: Date.now()
    }, { merge: true });
}

bindEvent('debtor-profile-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const nameInput = document.getElementById('profile-name-input');
    const catInput = document.getElementById('profile-category-input');
    const bonusInput = document.getElementById('profile-bonus-input');
    const name = nameInput ? nameInput.value.trim() : '';
    const category = catInput ? catInput.value : 'negocio';
    const bonusRate = Math.min(100, Math.max(0, parseFloat(bonusInput && bonusInput.value) || 0));
    if (!name) return;

    const shareToken = generateDebtShareToken();
    const docRef = await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'debtor_profiles'), {
        name, category, bonusRate, bonusPaidAmount: 0, shareToken, createdAt: Date.now()
    });

    selectedProfileId = docRef.id;
    profileListFilter = 'open';
    if (nameInput) nameInput.value = '';
    if (bonusInput) bonusInput.value = '';

    const matchingDebts = records.filter(r => !r.profileId && (r.name || '').trim().toLowerCase() === name.toLowerCase());
    for (const d of matchingDebts) {
        await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debts', d.id), { profileId: docRef.id });
    }

    try { await syncPublicDebtorProfile({ id: docRef.id, name, category, bonusRate, bonusPaidAmount: 0, shareToken }); } catch (err) {}
    showToast(`Perfil de ${name} criado! 👤✅`);
});

window.saveSelectedProfileBonus = async () => {
    if (!userId || !selectedProfileId) return;
    const profile = debtorProfiles.find(p => p.id === selectedProfileId);
    const bonusInput = document.getElementById('selected-profile-bonus-rate');
    if (!profile || !bonusInput) return;

    let nextRate = Math.min(100, Math.max(0, parseFloat(bonusInput.value) || 0));
    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debtor_profiles', profile.id), { bonusRate: nextRate });
    profile.bonusRate = nextRate;

    try { await syncPublicDebtorProfile(profile); } catch (err) {}
    renderDebtorProfilesUI();
    showToast(`Bónus de ${nextRate}% salvo no perfil de ${profile.name}! 🎁✅`);
};

window.resetSelectedProfileBonus = async () => {
    if (!userId || !selectedProfileId) return;
    const profile = debtorProfiles.find(p => p.id === selectedProfileId);
    if (!profile) return;
    if (!confirm(`Zerar a percentagem de bónus de "${profile.name}" para 0%?`)) return;

    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debtor_profiles', profile.id), { bonusRate: 0 });
    profile.bonusRate = 0;

    try { await syncPublicDebtorProfile(profile); } catch (err) {}
    renderDebtorProfilesUI();
    showToast(`Bónus de ${profile.name} zerado (0%)! ✅`, "info");
};

window.saveSelectedProfileBonusPaid = async () => {
    if (!userId || !selectedProfileId) return;
    const profile = debtorProfiles.find(p => p.id === selectedProfileId);
    const paidInput = document.getElementById('selected-profile-bonus-paid-input');
    if (!profile || !paidInput) return;

    const paidVal = Math.max(0, parseFloat(paidInput.value) || 0);
    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debtor_profiles', profile.id), {
        bonusPaidAmount: paidVal,
        bonusPaidUpdatedAt: Date.now()
    });
    profile.bonusPaidAmount = paidVal;

    try { await syncPublicDebtorProfile(profile); } catch (err) {}
    renderDebtorProfilesUI();
    showToast(`Bónus pago atualizado para ${formatKz(paidVal)}! 🎁✅`);
};

window.markAllPendingBonusAsPaid = async () => {
    if (!userId || !selectedProfileId) return;
    const profile = debtorProfiles.find(p => p.id === selectedProfileId);
    if (!profile) return;

    const summary = getProfileBonusSummary(profile);
    if (summary.totalEarned <= 0) {
        showToast("Este perfil ainda não tem bónus acumulado para marcar como pago.", "info");
        return;
    }
    if (summary.pending <= 0) {
        showToast("Todo o bónus deste cliente já está marcado como pago! ✅", "info");
        return;
    }

    const finalPaid = parseFloat(summary.totalEarned.toFixed(2));
    if (!confirm(`Marcar todo o bónus de "${profile.name}" (${formatKz(finalPaid)}) como já pago?`)) return;

    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debtor_profiles', profile.id), {
        bonusPaidAmount: finalPaid,
        bonusPaidUpdatedAt: Date.now()
    });
    profile.bonusPaidAmount = finalPaid;

    try { await syncPublicDebtorProfile(profile); } catch (err) {}
    renderDebtorProfilesUI();
    showToast(`Todo o bónus (${formatKz(finalPaid)}) marcado como PAGO! ✅🎉`);
};

window.selectDebtorProfile = (profileId) => {
    selectedProfileId = profileId || null;
    renderDebtorProfilesUI();
    renderDebtsList();
};

window.copySelectedProfileLink = async () => {
    if (!userId || !selectedProfileId) return;
    const profile = debtorProfiles.find(p => p.id === selectedProfileId);
    if (!profile) return;

    let token = profile.shareToken;
    if (!token) {
        token = generateDebtShareToken();
        await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debtor_profiles', profile.id), { shareToken: token });
        profile.shareToken = token;
    }

    try { await syncPublicDebtorProfile(profile); } catch (err) {}

    const url = buildDebtorProfileUrl(profile.id, token);
    try {
        const copied = await copyTextToClipboard(url);
        if (copied) showToast(`Link exclusivo do perfil de ${profile.name} copiado! 🔗✅`);
        else prompt("Copia o link exclusivo do perfil:", url);
    } catch (err) {
        prompt("Copia o link exclusivo do perfil:", url);
    }
};

window.deleteSelectedProfile = async () => {
    if (!userId || !selectedProfileId) return;
    const profile = debtorProfiles.find(p => p.id === selectedProfileId);
    if (!profile) return;
    if (!confirm(`Eliminar o perfil de "${profile.name}"? (As dívidas registadas não serão apagadas)`)) return;

    const oldId = selectedProfileId;
    selectedProfileId = null;
    await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'debtor_profiles', oldId));
    try { await deleteDoc(doc(db, 'artifacts', appId, 'public_debtor_profiles', oldId)); } catch (err) {}
    showToast("Perfil removido.", "info");
};

window.attachExistingDebtToSelectedProfile = async () => {
    if (!userId || !selectedProfileId) return;
    const selectEl = document.getElementById('existing-debt-select');
    const debtId = selectEl ? selectEl.value : '';
    if (!debtId) { showToast("Seleciona uma dívida existente para anexar.", "info"); return; }

    const profile = debtorProfiles.find(p => p.id === selectedProfileId);
    const debt = records.find(r => r.id === debtId);
    if (!profile || !debt) return;

    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debts', debtId), { profileId: profile.id, name: profile.name });
    debt.profileId = profile.id;
    debt.name = profile.name;

    try { await syncPublicDebtorProfile(profile); } catch (err) {}
    showToast(`Dívida anexada ao perfil de ${profile.name}! 🔗✅`);
    renderDebtorProfilesUI();
    renderDebtsList();
};

function renderDebtorProfilesUI() {
    const countEl = document.getElementById('dash-profiles-count');
    const chipsEl = document.getElementById('debtor-profiles-chips');
    const titleEl = document.getElementById('active-profile-title');
    const badgeEl = document.getElementById('active-profile-badge');
    const subEl = document.getElementById('active-profile-subtitle');
    const copyBtn = document.getElementById('btn-copy-profile-link');
    const delBtn = document.getElementById('btn-delete-profile');
    const bonusBox = document.getElementById('profile-bonus-box');
    const bonusRateInput = document.getElementById('selected-profile-bonus-rate');
    const bonusPaidInput = document.getElementById('selected-profile-bonus-paid-input');
    const attachBox = document.getElementById('attach-existing-debt-box');
    const selectEl = document.getElementById('existing-debt-select');
    const statOpen = document.getElementById('profile-stat-open');
    const statProfit = document.getElementById('profile-stat-profit');
    const statBonusLabel = document.getElementById('profile-stat-bonus-label');
    const statBonus = document.getElementById('profile-stat-bonus');
    const statBonusPaidSub = document.getElementById('profile-stat-bonus-paid-sub');
    const statPaid = document.getElementById('profile-stat-paid');

    if (countEl) countEl.textContent = debtorProfiles.length;
    if (!chipsEl) return;

    // Contadores e estilo do Separador de Perfis (Em Aberto vs. Liquidados 100% vs. Todos)
    const openProfiles = debtorProfiles.filter(p => !isProfileFullyPaid(p.id));
    const paidProfiles = debtorProfiles.filter(p => isProfileFullyPaid(p.id));

    const cOpen = document.getElementById('count-prof-open');
    const cPaid = document.getElementById('count-prof-paid');
    const cAll = document.getElementById('count-prof-all');
    if (cOpen) cOpen.textContent = openProfiles.length;
    if (cPaid) cPaid.textContent = paidProfiles.length;
    if (cAll) cAll.textContent = debtorProfiles.length;

    const btnOpen = document.getElementById('btn-prof-filter-open');
    const btnPaid = document.getElementById('btn-prof-filter-paid');
    const btnAll = document.getElementById('btn-prof-filter-all');
    const inactiveCls = 'px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-600 transition-all';
    if (btnOpen) btnOpen.className = profileListFilter === 'open' ? 'px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm transition-all' : inactiveCls;
    if (btnPaid) btnPaid.className = profileListFilter === 'paid' ? 'px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-300 shadow-sm transition-all' : inactiveCls;
    if (btnAll) btnAll.className = profileListFilter === 'all' ? 'px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm transition-all' : inactiveCls;

    const visibleProfiles = profileListFilter === 'open' ? openProfiles : (profileListFilter === 'paid' ? paidProfiles : debtorProfiles);

    const allChipClass = !selectedProfileId
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600';

    let chipsHtml = `<button type="button" onclick="selectDebtorProfile(null)" class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${allChipClass}">🌐 Todos (${records.length})</button>`;

    if (visibleProfiles.length === 0) {
        chipsHtml += `<span class="text-xs text-slate-400 italic self-center px-2">${profileListFilter === 'paid' ? 'Nenhum perfil 100% liquidado ainda.' : 'Nenhum perfil em aberto neste momento.'}</span>`;
    } else {
        chipsHtml += visibleProfiles.map(p => {
            const isSel = p.id === selectedProfileId;
            const pDebts = getDebtsForProfile(p.id);
            const fullyPaid = isProfileFullyPaid(p.id);
            const bSummary = getProfileBonusSummary(p);
            const chipStyle = isSel
                ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300 dark:ring-indigo-700'
                : (fullyPaid
                    ? 'bg-emerald-50 dark:bg-emerald-900/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 hover:bg-emerald-100'
                    : 'bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600');
            const catIcon = fullyPaid ? '✅' : (p.category === 'amigo' ? '🤝' : '💼');
            const bBadge = bSummary.rate > 0
                ? (bSummary.pending <= 0 && bSummary.paid > 0 ? ` • 🎁 Pago` : ` • 🎁 ${bSummary.rate}%`)
                : '';
            return `<button type="button" onclick="selectDebtorProfile('${p.id}')" class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${chipStyle}">${catIcon} ${p.name} (${pDebts.length})${bBadge}</button>`;
        }).join('');
    }

    chipsEl.innerHTML = chipsHtml;

    const selectedProfile = debtorProfiles.find(p => p.id === selectedProfileId);
    const targetDebts = selectedProfile ? getDebtsForProfile(selectedProfile.id) : records;

    let openSum = 0, profitSum = 0, bonusTotalSum = 0, paidSum = 0;
    targetDebts.forEach(rec => {
        const calc = getDynamicAmount(rec);
        const finalAmt = calc.currentAmount;
        const recProfit = Math.max(0, finalAmt - calc.base);
        const prof = selectedProfile || debtorProfiles.find(p =>
            (rec.profileId && p.id === rec.profileId) ||
            (!rec.profileId && (p.name || '').trim().toLowerCase() === (rec.name || '').trim().toLowerCase())
        );
        const bRate = prof ? (parseFloat(prof.bonusRate) || 0) : 0;
        const recBonus = (rec.category !== 'amigo' && (rec.type || 'receber') === 'receber' && bRate > 0)
            ? Math.max(0, calc.totalInterest) * (bRate / 100)
            : 0;

        profitSum += Math.max(0, recProfit - recBonus);
        bonusTotalSum += recBonus;
        if (rec.isPaid) paidSum += finalAmt;
        else if ((rec.type || 'receber') === 'receber') openSum += finalAmt;
    });

    const bonusPaidSum = selectedProfile
        ? Math.max(0, parseFloat(selectedProfile.bonusPaidAmount) || 0)
        : debtorProfiles.reduce((acc, p) => acc + Math.max(0, parseFloat(p.bonusPaidAmount) || 0), 0);
    const bonusPendingSum = Math.max(0, bonusTotalSum - bonusPaidSum);
    const activeBonusRate = selectedProfile ? (parseFloat(selectedProfile.bonusRate) || 0) : 0;

    if (statOpen) statOpen.textContent = formatKz(openSum);
    if (statProfit) statProfit.textContent = formatKz(profitSum);
    if (statBonusLabel) statBonusLabel.textContent = selectedProfile
        ? `🎁 Bónus Pendente (${activeBonusRate}%)${bonusPendingSum <= 0 && bonusPaidSum > 0 ? ' • Quitado ✅' : ''}`
        : `🎁 Bónus Pendente (Geral)`;
    if (statBonus) statBonus.textContent = formatKz(bonusPendingSum);
    if (statBonusPaidSub) statBonusPaidSub.textContent = `Já pago: ${formatKz(bonusPaidSum)} • Total: ${formatKz(bonusTotalSum)}`;
    if (statPaid) statPaid.textContent = formatKz(paidSum);

    if (selectedProfile) {
        const fullyPaid = isProfileFullyPaid(selectedProfile.id);
        if (titleEl) titleEl.textContent = `Perfil: ${selectedProfile.name}`;
        if (badgeEl) badgeEl.textContent = fullyPaid ? '✅ Liquidado 100%' : (selectedProfile.category === 'amigo' ? '🤝 Amigo' : '💼 Negócio');
        if (subEl) subEl.textContent = `${targetDebts.length} dívida(s) associada(s) • Bónus: ${activeBonusRate}% (Pago: ${formatKz(bonusPaidSum)} | Pendente: ${formatKz(bonusPendingSum)})`;
        if (copyBtn) copyBtn.classList.remove('hidden');
        if (delBtn) delBtn.classList.remove('hidden');
        if (bonusBox) bonusBox.classList.remove('hidden');
        if (bonusRateInput) bonusRateInput.value = activeBonusRate;
        if (bonusPaidInput) bonusPaidInput.value = Number(bonusPaidSum.toFixed(2));
        if (attachBox) attachBox.classList.remove('hidden');

        const personNameInput = document.getElementById('personName');
        if (personNameInput && !personNameInput.value) personNameInput.value = selectedProfile.name;

        if (selectEl) {
            const availableDebts = records.filter(r => r.profileId !== selectedProfile.id);
            if (availableDebts.length === 0) {
                selectEl.innerHTML = `<option value="">Nenhuma outra dívida disponível para anexar</option>`;
            } else {
                selectEl.innerHTML = availableDebts.map(d => {
                    const c = getDynamicAmount(d);
                    return `<option value="${d.id}">${d.name || 'Sem nome'} — ${formatKz(c.currentAmount)} (${d.isPaid ? 'Liquidada' : 'Em aberto'})</option>`;
                }).join('');
            }
        }
    } else {
        if (titleEl) titleEl.textContent = 'Todos os Devedores (Visão Geral)';
        if (badgeEl) badgeEl.textContent = 'Geral';
        if (subEl) subEl.textContent = 'Seleciona ou cria um perfil acima para anexar dívidas existentes, gerir bónus pagos/pendentes e gerar o link exclusivo do cliente.';
        if (copyBtn) copyBtn.classList.add('hidden');
        if (delBtn) delBtn.classList.add('hidden');
        if (bonusBox) bonusBox.classList.add('hidden');
        if (attachBox) attachBox.classList.add('hidden');
    }
}

/* =========================================================================
   CÁLCULO DINÂMICO DE JUROS PROPORCIONAIS POR SEMANA + MULTA (V5.0)
   ========================================================================= */
function getDynamicAmount(rec) {
    const base = rec.baseAmount !== undefined ? parseFloat(rec.baseAmount) : (parseFloat(rec.amount) || 0);
    const contractWeeks = Math.max(1, parseInt(rec.duration) || 1);
    const interestRate = parseFloat(rec.interest) || 0;
    const pr = rec.penaltyRate !== undefined ? parseFloat(rec.penaltyRate) : 5;
    const waivedPenaltyPct = parseFloat(rec.waivedPenaltyPct) || 0;
    const waivedPenaltyKz = (base * (waivedPenaltyPct / 100)) + (parseFloat(rec.waivedPenalty) || 0);
    const isBusinessReceivable = (rec.type || 'receber') === 'receber' && rec.category !== 'amigo';

    let chargedWeeks = contractWeeks;
    let totalInterest = 0;
    let currentAmount = base;
    let p = 0;
    let l = { isLate: false, w: 0 };

    if (rec.isPaid) {
        if (rec.paidWeeks !== undefined && rec.paidWeeks !== null && isBusinessReceivable) {
            chargedWeeks = Math.max(1, parseInt(rec.paidWeeks) || 1);
            totalInterest = base * (interestRate / 100) * chargedWeeks;
            currentAmount = rec.amount !== undefined ? parseFloat(rec.amount) : (base + totalInterest);
        } else {
            currentAmount = parseFloat(rec.amount) || base;
            totalInterest = Math.max(0, currentAmount - base);
            chargedWeeks = contractWeeks;
        }
    } else if (isBusinessReceivable) {
        // Cálculo proporcional às semanas decorridas (mínimo 1 semana, máximo prazo do contrato)
        const startObj = parseLocalDate(rec.startDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (startObj) {
            const daysElapsed = Math.floor((today.getTime() - startObj.getTime()) / 86400000);
            if (daysElapsed <= 0) {
                chargedWeeks = 1;
            } else {
                chargedWeeks = Math.min(contractWeeks, Math.max(1, Math.ceil(daysElapsed / 7)));
            }
        } else {
            chargedWeeks = contractWeeks;
        }

        totalInterest = base * (interestRate / 100) * chargedWeeks;
        currentAmount = base + totalInterest;

        // Multa de atraso após a Data Final (incide apenas sobre o Valor Base)
        const endObj = parseLocalDate(rec.endDate);
        if (endObj && today > endObj) {
            const daysLate = Math.round((today.getTime() - endObj.getTime()) / 86400000);
            if (daysLate > 0) {
                l.isLate = true;
                const w = Math.ceil(daysLate / 7);
                l.w = w;
                const rawPenalty = base * (pr / 100) * w;
                p = Math.max(0, rawPenalty - waivedPenaltyKz);
                currentAmount += p;
            }
        }
    } else {
        currentAmount = parseFloat(rec.amount) || base;
        totalInterest = Math.max(0, currentAmount - base);
    }

    return {
        currentAmount,
        base,
        totalInterest,
        penalty: p,
        waivedPenaltyPct,
        waivedPenaltyKz,
        lateInfo: l,
        penaltyRate: pr,
        contractWeeks,
        chargedWeeks
    };
}

function updateFinanceDashboard() {
    try {
        let ce = 0, cs = 0, td = 0;
        cofreRecords.forEach(r => {
            const amt = parseFloat(r.amount) || 0;
            if (r.type === 'entrada') { ce += amt; if (r.applyTithe) td += (parseFloat(r.titheValue) || 0); }
            else cs += amt;
        });
        let tr = 0, tp = 0;
        records.forEach(rec => {
            if (!rec.isPaid) {
                const { currentAmount } = getDynamicAmount(rec);
                if ((rec.type || 'receber') === 'receber') tr += currentAmount;
                else tp += currentAmount;
            }
        });
        if (document.getElementById('cofre-saldo-real')) document.getElementById('cofre-saldo-real').textContent = formatKz(ce - cs - td);
        if (document.getElementById('cofre-dizimo')) document.getElementById('cofre-dizimo').textContent = formatKz(td);
        if (document.getElementById('cofre-saldo-contabilistico')) document.getElementById('cofre-saldo-contabilistico').textContent = formatKz((ce - cs - td) + tr - tp);
        if (document.getElementById('dash-receber')) document.getElementById('dash-receber').textContent = formatKz(tr);
        if (document.getElementById('dash-pagar')) document.getElementById('dash-pagar').textContent = formatKz(tp);
        renderDebtorProfilesUI();
        renderDebtsList();
    } catch (e) { console.error("Erro painel div:", e); }
}

const startInput = document.getElementById('startDate'), endInput = document.getElementById('endDate'), durInput = document.getElementById('duration');
const calcEnd = () => {
    if (startInput && durInput && endInput && startInput.value && durInput.value) {
        const startObj = parseLocalDate(startInput.value);
        if (startObj) {
            const endObj = new Date(startObj.getTime() + (parseInt(durInput.value) * 7 * 86400000));
            endInput.value = endObj.getFullYear() + '-' + String(endObj.getMonth() + 1).padStart(2, '0') + '-' + String(endObj.getDate()).padStart(2, '0');
            updatePrev();
        }
    }
};
const updatePrev = () => {
    const amtEl = document.getElementById('amount'), intEl = document.getElementById('interest'), prevEl = document.getElementById('final-amount-preview');
    if (!amtEl || !intEl || !durInput || !prevEl) return;
    const a = parseFloat(amtEl.value) || 0, i = parseFloat(intEl.value) || 0, w = parseInt(durInput.value) || 1;
    prevEl.textContent = formatKz(a + (a * (i / 100) * w));
};
bindEvent('startDate', 'change', calcEnd);
bindEvent('duration', 'input', calcEnd);
bindEvent('amount', 'input', updatePrev);
bindEvent('interest', 'input', updatePrev);

bindEvent('record-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const a = parseFloat(document.getElementById('amount').value);
    const i = parseFloat(document.getElementById('interest').value) || 0;
    const w = parseInt(durInput.value) || 1;
    const pr = parseFloat(document.getElementById('penaltyRate').value) || 0;
    const category = document.querySelector('input[name="debt-category"]:checked').value;
    const personNameVal = document.getElementById('personName').value.trim();
    let linkedProfileId = selectedProfileId || null;

    if (!linkedProfileId && personNameVal) {
        const existingProf = debtorProfiles.find(p => (p.name || '').trim().toLowerCase() === personNameVal.toLowerCase());
        if (existingProf) linkedProfileId = existingProf.id;
    }

    try {
        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'debts'), {
            type: document.querySelector('input[name="type"]:checked').value,
            category, name: personNameVal, profileId: linkedProfileId,
            baseAmount: a, interest: i, penaltyRate: pr, waivedPenaltyPct: 0, waivedPenalty: 0,
            duration: w, startDate: startInput.value, endDate: endInput.value,
            amount: a + (a * (i / 100) * w), isPaid: false, createdAt: Date.now()
        });
        if (linkedProfileId) {
            const prof = debtorProfiles.find(p => p.id === linkedProfileId);
            if (prof) { try { await syncPublicDebtorProfile(prof); } catch (err) {} }
        }
        e.target.reset();
        const pinEl = document.getElementById('pinDefaults');
        if (pinEl && pinEl.checked) {
            if (localStorage.getItem('versatil_def_duration')) document.getElementById('duration').value = localStorage.getItem('versatil_def_duration');
            if (localStorage.getItem('versatil_def_interest')) document.getElementById('interest').value = localStorage.getItem('versatil_def_interest');
            if (localStorage.getItem('versatil_def_penalty')) document.getElementById('penaltyRate').value = localStorage.getItem('versatil_def_penalty');
        }
        updatePrev();
        showToast("Dívida Registada!");
    } catch (er) {}
});

window.togglePaid = async (id, isCurrentlyPaid) => {
    if (!userId) return;
    const rec = records.find(r => r.id === id);
    if (!rec) return;

    if (!isCurrentlyPaid) {
        const { currentAmount, base, totalInterest, chargedWeeks, contractWeeks } = getDynamicAmount(rec);
        const lucroBruto = Math.max(0, currentAmount - base);
        const linkedProf = debtorProfiles.find(p =>
            (rec.profileId && p.id === rec.profileId) ||
            (!rec.profileId && (p.name || '').trim().toLowerCase() === (rec.name || '').trim().toLowerCase())
        );
        const bonusRate = linkedProf ? (parseFloat(linkedProf.bonusRate) || 0) : 0;
        const bonusCliente = (rec.type === 'receber' && rec.category !== 'amigo' && bonusRate > 0)
            ? Math.max(0, totalInterest) * (bonusRate / 100)
            : 0;
        const lucroLiquido = Math.max(0, lucroBruto - bonusCliente);
        const paidDateStr = getTodayISO();

        const weeksLabel = (rec.type === 'receber' && rec.category !== 'amigo')
            ? `\n• Juros Proporcionais: ${chargedWeeks} de ${contractWeeks} semana(s)`
            : '';

        const msgConfirm = bonusCliente > 0
            ? `Liquidar dívida de ${rec.name}?${weeksLabel}\n\n• Capital (Bruto): ${formatKz(base)} (sem dízimo)\n• Bónus do Cliente (${bonusRate}%): -${formatKz(bonusCliente)} (retirado do lucro)\n• Lucro Líquido p/ Cofre: ${formatKz(lucroLiquido)} (com 10% dízimo)`
            : `Liquidar dívida de ${rec.name} por ${formatKz(currentAmount)}?${weeksLabel}\n\n• Bruto: ${formatKz(base)} (sem dízimo)\n• Lucro: ${formatKz(lucroLiquido)} (10% dízimo só sobre o lucro)`;

        if (confirm(msgConfirm)) {
            const nowTs = Date.now();
            if (rec.type === 'receber') {
                await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'cofre'), {
                    type: 'entrada', amount: base, desc: `Reembolso Bruto (Capital): ${rec.name}`, applyTithe: false, titheValue: 0, createdAt: nowTs
                });
                if (lucroLiquido > 0) {
                    await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'cofre'), {
                        type: 'entrada',
                        amount: lucroLiquido,
                        desc: bonusCliente > 0
                            ? `Lucro Líquido Dívida (${rec.name} • ${chargedWeeks}/${contractWeeks} sem. • Bónus -${formatKz(bonusCliente)})`
                            : `Lucro Dívida (${rec.name} • ${chargedWeeks}/${contractWeeks} sem.)`,
                        applyTithe: true,
                        titheValue: lucroLiquido * 0.1,
                        createdAt: nowTs + 1
                    });
                }
            } else {
                await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'cofre'), {
                    type: 'saida', amount: currentAmount, desc: `Liquidação Dívida: ${rec.name} (Pago)`, applyTithe: false, titheValue: 0, createdAt: nowTs
                });
            }

            await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debts', id), {
                isPaid: true,
                amount: currentAmount,
                paidWeeks: chargedWeeks,
                paidDate: paidDateStr
            });
            rec.isPaid = true;
            rec.amount = currentAmount;
            rec.paidWeeks = chargedWeeks;
            rec.paidDate = paidDateStr;

            if (linkedProf) {
                try { await syncPublicDebtorProfile(linkedProf); } catch (err) {}
            }

            showToast(
                bonusCliente > 0
                    ? `Liquidado (${chargedWeeks}/${contractWeeks} sem.)! Bónus de ${formatKz(bonusCliente)} descontado e restante no Cofre! ✅`
                    : `Liquidação (${chargedWeeks}/${contractWeeks} sem.) concluída e Cofre atualizado! ✅`
            );
        }
    } else {
        if (confirm("Desfazer a liquidação desta dívida? (Nota: Os registos no Cofre NÃO serão apagados automaticamente)")) {
            await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'debts', id), {
                isPaid: false,
                paidWeeks: null,
                paidDate: null
            });
            rec.isPaid = false;
            rec.paidWeeks = null;
            rec.paidDate = null;
            if (rec.profileId) {
                const prof = debtorProfiles.find(p => p.id === rec.profileId);
                if (prof) { try { await syncPublicDebtorProfile(prof); } catch (err) {} }
            }
            showToast("Dívida reaberta!");
        }
    }
};

window.deleteRecord = async (id) => {
    if (userId && confirm("Tem a certeza que deseja eliminar esta dívida permanentemente?")) {
        const rec = records.find(r => r.id === id);
        await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'debts', id));
        records = records.filter(r => r.id !== id);
        if (rec && rec.profileId) {
            const prof = debtorProfiles.find(p => p.id === rec.profileId);
            if (prof) { try { await syncPublicDebtorProfile(prof); } catch (err) {} }
        }
    }
};

bindEvent('filter-status', 'change', updateFinanceDashboard);

function renderDebtsList() {
    try {
        const filterEl = document.getElementById('filter-status');
        const listEl = document.getElementById('records-list');
        if (!listEl) return;
        const filter = filterEl ? filterEl.value : 'active';
        const baseRecords = selectedProfileId ? getDebtsForProfile(selectedProfileId) : records;
        const filtered = baseRecords.filter(r => {
            if (filter === 'active') return !r.isPaid;
            if (filter === 'paid') return r.isPaid;
            if (filter === 'late') { const { lateInfo } = getDynamicAmount(r); return !r.isPaid && lateInfo.isLate; }
            if (filter === 'ontime') { const { lateInfo } = getDynamicAmount(r); return !r.isPaid && !lateInfo.isLate && r.category !== 'amigo'; }
            if (filter === 'amigo') return r.category === 'amigo';
            return true;
        });

        listEl.innerHTML = filtered.map(rec => {
            const { currentAmount, base, totalInterest, penalty, waivedPenaltyPct, waivedPenaltyKz, lateInfo, penaltyRate, contractWeeks, chargedWeeks } = getDynamicAmount(rec);
            const isAmigo = rec.category === 'amigo';
            const recType = rec.type || 'receber';

            let breakdownInfo = '';
            if (recType === 'receber') {
                if (!isAmigo) {
                    const weekBadge = rec.isPaid
                        ? `${chargedWeeks}/${contractWeeks} sem.${rec.paidDate ? ` • Pago em ${formatDate(rec.paidDate)}` : ''}`
                        : `${chargedWeeks}/${contractWeeks} sem. decorridas`;
                    let interestRateStr = rec.interest !== undefined ? ` (${rec.interest}% • ${weekBadge})` : '';
                    breakdownInfo = `<div class="mt-2.5 p-2.5 bg-slate-50 dark:bg-slate-900/50 rounded-lg text-[10px] sm:text-[11px] space-y-1.5 w-full border border-slate-100 dark:border-slate-800">
                        <div class="flex justify-between items-center gap-2"><span class="text-slate-500">Valor Bruto:</span><span class="font-medium dark:text-slate-300 whitespace-nowrap">${formatKz(base)}</span></div>
                        <div class="flex justify-between items-center gap-2"><span class="text-slate-500">Juros Proporcionais${interestRateStr}:</span><span class="font-medium dark:text-slate-300 whitespace-nowrap">${formatKz(totalInterest)}</span></div>
                        ${waivedPenaltyKz > 0 ? `<div class="flex justify-between items-center gap-2 text-amber-600 dark:text-amber-400"><span>Multa Perdoada (${waivedPenaltyPct ? `-${waivedPenaltyPct}%` : 'Ajuste'}):</span><span class="font-bold whitespace-nowrap">-${formatKz(waivedPenaltyKz)}</span></div>` : ''}
                        ${penalty > 0 ? `<div class="flex justify-between items-center gap-2 text-rose-500"><span class="font-bold">Multa Atraso (${penaltyRate}%/sem s/ bruto):</span><span class="font-bold whitespace-nowrap">+${formatKz(penalty)}</span></div>` : ''}
                        <div class="flex justify-between items-center gap-2 border-t border-slate-200 dark:border-slate-700 pt-1.5 mt-1.5 font-bold ${rec.isPaid ? 'text-slate-500' : 'text-indigo-600 dark:text-indigo-400'}"><span>${rec.isPaid ? 'Total Pago:' : 'Total Atual (Hoje):'}</span><span class="whitespace-nowrap">${formatKz(currentAmount)}</span></div>
                    </div>`;
                } else {
                    breakdownInfo = `<div class="mt-2.5 p-2 bg-slate-50 dark:bg-slate-900/50 rounded-lg text-[10px] sm:text-[11px] w-full border border-slate-100 dark:border-slate-800">
                        <div class="flex justify-between items-center gap-2"><span class="text-slate-500">Emprestado (Amigo - Sem Juros):</span><span class="font-bold dark:text-slate-300 whitespace-nowrap">${formatKz(base)}</span></div>
                    </div>`;
                }
            } else {
                breakdownInfo = `<div class="mt-2.5 p-2 bg-slate-50 dark:bg-slate-900/50 rounded-lg text-[10px] sm:text-[11px] w-full border border-slate-100 dark:border-slate-800">
                    <div class="flex justify-between items-center gap-2"><span class="text-slate-500">Valor a Pagar:</span><span class="font-bold dark:text-slate-300 whitespace-nowrap">${formatKz(base)}</span></div>
                </div>`;
            }

            const dateDisplay = rec.endDate ? `${formatDate(rec.startDate)} até ${formatDate(rec.endDate)}` : formatDate(rec.startDate);
            let auraClass = 'border-slate-200 dark:border-slate-700';
            if (!rec.isPaid) {
                if (lateInfo.isLate) auraClass = 'border-rose-400 dark:border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.4)] ring-1 ring-rose-400 dark:ring-rose-500';
                else if (isAmigo) auraClass = 'border-blue-400 dark:border-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.4)] ring-1 ring-blue-400 dark:ring-blue-500';
                else auraClass = 'border-emerald-400 dark:border-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.4)] ring-1 ring-emerald-400 dark:ring-emerald-500';
            }

            return `
            <div class="bg-white dark:bg-slate-800 border ${auraClass} ${rec.isPaid ? 'opacity-60' : ''} rounded-xl p-3 sm:p-4 flex flex-col gap-1 sm:gap-2 group transition-all duration-300">
                <div class="flex justify-between items-start gap-2">
                    <div class="flex items-center gap-2 sm:gap-3 overflow-hidden">
                        <button onclick="togglePaid('${rec.id}',${!!rec.isPaid})" class="w-6 h-6 sm:w-7 sm:h-7 rounded-lg border-2 flex items-center justify-center transition-all shrink-0 ${rec.isPaid ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-transparent'}">
                            <i class="ph-bold ph-check text-xs sm:text-sm"></i>
                        </button>
                        <div class="truncate">
                            <h4 class="font-bold text-xs sm:text-sm dark:text-white ${rec.isPaid ? 'line-through text-slate-400' : ''} flex flex-wrap gap-1 items-center">${rec.name || 'Sem nome'} <span class="text-[9px] px-1.5 py-0.5 rounded ${recType === 'receber' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${recType}</span> ${isAmigo ? `<span class="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">🤝 Amigo</span>` : ''}</h4>
                            <p class="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate"><i class="ph-fill ph-calendar"></i> ${dateDisplay}</p>
                        </div>
                    </div>
                    <div class="text-right shrink-0 flex flex-col items-end gap-1.5">
                        <span class="font-bold block text-sm ${rec.isPaid ? 'text-slate-400' : (recType === 'receber' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')} whitespace-nowrap">${recType === 'receber' ? '+' : '-'}${formatKz(currentAmount)}</span>
                        <button onclick="deleteRecord('${rec.id}')" class="text-slate-300 hover:text-rose-500 bg-slate-50 dark:bg-slate-700/50 p-1.5 rounded-lg"><i class="ph-fill ph-trash"></i></button>
                    </div>
                </div>
                ${breakdownInfo}
            </div>`;
        }).join('') || '<p class="text-center text-sm text-slate-400 py-4">Nenhum registo.</p>';
    } catch (e) { console.error("Erro Listagem Dividas", e); }
}

/* =========================================================================
   METAS, MARKETING & TUTORIAL
   ========================================================================= */
window.addGoal = async (e, o) => {
    e.preventDefault();
    const t = document.getElementById(`goal-input-${o}`).value;
    const d = (document.getElementById('goal-date-filter') && document.getElementById('goal-date-filter').value) || getTodayISO();
    if (t && userId) {
        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'goals'), { owner: o, text: t, date: d, completed: false, postponements: 0, createdAt: Date.now() });
        e.target.reset();
    }
};
window.toggleGoal = async (id, c) => { if (userId) await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'goals', id), { completed: !c }); };
window.deleteGoal = async (id) => { if (userId && confirm("Tem a certeza que deseja eliminar esta meta?")) await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'goals', id)); };
window.saveAsFavorite = async (owner, text) => {
    if (!userId) return;
    if (favoriteGoals.some(f => f.owner === owner && f.text === text)) { showToast("Esta meta já é fixa!", "info"); return; }
    await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'favorites'), { owner, text, createdAt: Date.now() });
    showToast("Salva como Meta Fixa ⭐");
};
window.loadFavorites = async (owner) => {
    if (!userId) return;
    const targetDate = (document.getElementById('goal-date-filter') && document.getElementById('goal-date-filter').value) || getTodayISO();
    const favs = favoriteGoals.filter(f => f.owner === owner);
    let added = 0;
    for (let f of favs) {
        if (!goals.some(g => g.owner === owner && g.date === targetDate && g.text === f.text)) {
            await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'goals'), { owner, text: f.text, date: targetDate, completed: false, postponements: 0, createdAt: Date.now() });
            added++;
        }
    }
    if (added > 0) showToast(`${added} metas carregadas!`);
    else showToast("Todas as metas fixas já estão na lista de hoje.", "info");
};
window.postponeGoal = async (id, currentDateStr, postponements) => {
    if (!userId) return;
    const currentP = postponements || 0;
    if (currentP >= 2) { showToast("Não podes adiar mais de 2 vezes!", "error"); return; }
    const baseDate = currentDateStr || getTodayISO();
    const [y, m, d] = baseDate.split('-');
    const dateObj = new Date(y, m - 1, d);
    dateObj.setDate(dateObj.getDate() + 1);
    const nextDateStr = dateObj.getFullYear() + '-' + String(dateObj.getMonth() + 1).padStart(2, '0') + '-' + String(dateObj.getDate()).padStart(2, '0');
    await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'goals', id), { date: nextDateStr, postponements: currentP + 1 });
    showToast("Meta adiada para amanhã ➡️", "info");
};
bindEvent('goal-date-filter', 'change', () => renderGoals());

function renderGoals() {
    try {
        const filterEl = document.getElementById('goal-date-filter');
        const d = (filterEl && filterEl.value) ? filterEl.value : getTodayISO();
        const r = (o) => {
            const el = document.getElementById(`goals-list-${o}`);
            if (!el) return;
            const ownerGoals = goals.filter(g => (g.owner || 'josemar') === o && (!g.date || g.date === d));
            el.innerHTML = ownerGoals.map(g => `<div class="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm ${g.completed ? 'opacity-60' : ''}"><div class="flex items-center gap-3"><button onclick="toggleGoal('${g.id}',${!!g.completed})" class="w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 ${g.completed ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600 text-transparent'}"><i class="ph-bold ph-check text-xs"></i></button><span class="text-sm font-medium ${g.completed ? 'line-through text-slate-500' : 'dark:text-slate-200'}">${g.text || ''}</span></div><div class="flex items-center gap-2 ml-2"><button onclick="saveAsFavorite('${o}', '${(g.text || '').replace(/'/g, "\\'")}')" class="text-slate-300 hover:text-amber-500" title="Tornar Fixa Diária"><i class="ph-fill ph-star"></i></button>${(!g.completed && (g.postponements || 0) < 2) ? `<button onclick="postponeGoal('${g.id}', '${g.date || d}', ${g.postponements || 0})" class="text-slate-300 hover:text-blue-500" title="Adiar para amanhã"><i class="ph-bold ph-arrow-right"></i></button>` : ''}<button onclick="deleteGoal('${g.id}')" class="text-slate-300 hover:text-rose-500"><i class="ph-bold ph-trash"></i></button></div></div>`).join('') || '<p class="text-xs text-slate-400 text-center py-4">Nenhuma meta.</p>';
        };
        r('josemar'); r('kiriana');
    } catch (e) { console.error("Erro Metas", e); }
}

bindEvent('post-form', 'submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    try {
        await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'posts'), { text: document.getElementById('post-input').value, status: 'ideia', createdAt: Date.now() });
        e.target.reset();
        showToast("Ideia adicionada!");
    } catch (er) {}
});
window.deletePost = async (id) => { if (userId && confirm("Tem a certeza que deseja eliminar este post?")) await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'posts', id)); };

function renderPosts() {
    const listEl = document.getElementById('posts-list');
    if (!listEl) return;
    if (posts.length === 0) { listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Nenhuma ideia de post registada.</p>`; return; }
    listEl.innerHTML = posts.map(p => `<div class="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm group"><span class="text-sm dark:text-slate-200">${p.text}</span><button onclick="deletePost('${p.id}')" class="text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"><i class="ph-fill ph-trash text-lg"></i></button></div>`).join('');
}

const tutorialSteps = [
    { tab: 'tab-cofre', target: 'tut-tabs', title: '1. Bem-vindos à Versátil Trade V5.0!', text: 'Esta barra de navegação dá acesso rápido às 10 áreas do vosso ecossistema empresarial, pessoal e de conexão. Vamos fazer um tour completo!' },
    { tab: 'tab-cofre', target: 'tut-saldo', title: '2. Cofre & Dízimo Automático', text: 'Aqui acompanham o Saldo Real disponível em caixa, o Saldo Contabilístico e os 10% do Dízimo calculados sobre o lucro.' },
    { tab: 'tab-cofre', target: 'tut-nova-mov', title: '3. Registo de Caixa', text: 'Lança entradas e saídas em segundos. Nas entradas, podes marcar para separar automaticamente os 10% do Dízimo.' },
    { tab: 'tab-pedidos', target: 'tut-pedidos-main', title: '4. Gestão de Pedidos & Clientes', text: 'Cria encomendas com valor, data e local. Quando moves um pedido para "Entregues", o valor entra sozinho no Cofre!' },
    { tab: 'tab-dividas', target: 'tut-dividas-main', title: '5. Perfis, Juros Proporcionais & Bónus', text: 'Filtra clientes Em Aberto vs. Liquidados, cobra juros proporcionais às semanas decorridas e marca bónus como pagos!' },
    { tab: 'tab-metas', target: 'tut-metas-main', title: '6. Metas Diárias (Josemar & Kiriana)', text: 'Organiza as tarefas de cada sócio por data, guarda metas fixas com a estrela ⭐ e adia até 2 vezes quando necessário.' },
    { tab: 'tab-saude', target: 'tut-saude-main', title: '7. Saúde, Skincare 60 Dias & Nutrição', text: 'Edita qualquer dia do calendário de 60 dias, cria metas de treino para ambos e planeia Matabicho, Almoço e Jantar com alarmes!' },
    { tab: 'tab-carinhos', target: 'tut-carinhos-main', title: '8. Mural de Carinhos & Mensagens Fofas ❤️⭐', text: 'Bilhetes de carinho duram 7 dias, lembretes importantes ficam fixos, e podes favoritar na estrela ⭐ para guardar nas Mensagens Fofas!' },
    { tab: 'tab-leitura', target: 'tut-leitura-main', title: '9. Sala de Leitura em Tempo Real 📚', text: 'Alternem livros da biblioteca com um clique, ajustem o zoom, leiam em tela cheia e acompanhem as páginas um do outro.' },
    { tab: 'tab-alambamento', target: 'tut-alambamento-main', title: '10. O Nosso Alambamento 💍', text: 'Controla item por item as compras da cerimónia (Família do Pai, Mãe, Bebidas e Dote) com barra de progresso em tempo real.' },
    { tab: 'tab-redes', target: 'tut-redes-main', title: '11. Marketing & Redes Sociais', text: 'Guarda ideias de Reels e campanhas e acede rapidamente ao Instagram, Facebook, TikTok, Canva e WhatsApp Business.' },
    { tab: 'tab-precificacao', target: 'tut-calc-main', title: '12. Calculadora & Hardware nas Configurações ⚙️', text: 'Calcula o preço ideal por lote! E no botão ⚙️ Configurações encontras a aba Hardware para ajustar prazos, juros e perdoar multas (-5%)!' }
];

let currentTutorialStep = 0;
window.isTutorialRunning = false;
window.checkTutorial = () => { if (localStorage.getItem('versatil_tutorial_disabled_forever') !== 'true' && localStorage.getItem('versatil_tutorial_done') !== 'true') startTutorial(); };
window.startTutorial = () => { currentTutorialStep = 0; window.isTutorialRunning = true; const m = document.getElementById('tutorial-modal'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); } showTutorialStep(); };
window.skipTutorial = (markDone = true) => { if (markDone) localStorage.setItem('versatil_tutorial_done', 'true'); window.isTutorialRunning = false; const m = document.getElementById('tutorial-modal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } removeHighlights(); };
window.disableTutorialForever = () => { localStorage.setItem('versatil_tutorial_disabled_forever', 'true'); localStorage.setItem('versatil_tutorial_done', 'true'); const cb = document.getElementById('toggle-tutorial-forever'); if (cb) cb.checked = false; skipTutorial(true); showToast("Tutorial desativado de vez! Podes reativá-lo nas Configurações ⚙️.", "info"); };
window.toggleTutorialSetting = (enabled) => { if (enabled) { localStorage.setItem('versatil_tutorial_disabled_forever', 'false'); localStorage.removeItem('versatil_tutorial_done'); showToast("Modo Tutorial reativado! 🛟"); } else { localStorage.setItem('versatil_tutorial_disabled_forever', 'true'); showToast("Modo Tutorial desativado de vez. 🚫", "info"); } };
window.nextTutorialStep = () => { currentTutorialStep++; if (currentTutorialStep >= tutorialSteps.length) { skipTutorial(true); switchTab('tab-cofre'); showToast("Tour completo concluído com sucesso! 🚀🎉"); return; } showTutorialStep(); };
window.prevTutorialStep = () => { if (currentTutorialStep > 0) { currentTutorialStep--; showTutorialStep(); } };

function showTutorialStep() {
    removeHighlights();
    const step = tutorialSteps[currentTutorialStep];
    const total = tutorialSteps.length;
    if (step.tab) switchTab(step.tab);
    document.getElementById('tutorial-step-badge').textContent = `Passo ${currentTutorialStep + 1} de ${total}`;
    document.getElementById('tutorial-progress-bar').style.width = `${Math.round(((currentTutorialStep + 1) / total) * 100)}%`;
    document.getElementById('tutorial-title').textContent = step.title;
    document.getElementById('tutorial-text').textContent = step.text;
    const prevBtn = document.getElementById('tutorial-prev-btn');
    if (prevBtn) prevBtn.style.visibility = currentTutorialStep === 0 ? 'hidden' : 'visible';
    document.getElementById('tutorial-next-btn').innerHTML = currentTutorialStep === total - 1 ? 'Concluir Tour <i class="ph-bold ph-check ml-1"></i>' : 'Próximo <i class="ph-bold ph-arrow-right ml-1"></i>';
    setTimeout(() => {
        const targetEl = document.getElementById(step.target);
        if (targetEl) { targetEl.classList.add('tutorial-highlight'); targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    }, 120);
}
function removeHighlights() { document.querySelectorAll('.tutorial-highlight').forEach(el => el.classList.remove('tutorial-highlight')); }

initApp();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
}

