/**
 * Unified Deposit Methods (Instant Top-Up via Selar + Crypto handoff)
 * Shared module — injects its own DOM/CSS (dm- prefix).
 * Auto-renders into any <div id="deposit-methods"> on the page.
 * Exports window.openTopupForFee({ fee, withdrawalId, onSuccess })
 */
(function () {
    // Resolve API base lazily at call time — do NOT cache at load.
    function getApiBase() {
        if (typeof window.API_BASE !== 'undefined' && window.API_BASE) {
            return window.API_BASE;
        }
        if (typeof API_BASE_URL !== 'undefined' && API_BASE_URL) {
            return API_BASE_URL;
        }
        const { hostname, protocol } = window.location;
        const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
        if (isLocalHost || protocol === 'file:' || hostname === '') {
            return 'http://localhost:3001';
        }
        return 'https://back.jetbetaviator.com';
    }

    function getToken() {
        return localStorage.getItem('user_token') || localStorage.getItem('token');
    }

    function getCurrency() {
        if (typeof window.getUserCurrency === 'function') {
            return window.getUserCurrency();
        }
        try {
            const userData = JSON.parse(localStorage.getItem('userData') || '{}');
            return userData.currency || 'USD';
        } catch {
            return 'USD';
        }
    }

    function getUserMeta() {
        try {
            const userData = JSON.parse(localStorage.getItem('userData') || '{}');
            return { username: userData.username || null, email: userData.email || null };
        } catch {
            return { username: null, email: null };
        }
    }

    function fmt(amount, currency) {
        if (typeof window.formatCurrency === 'function') {
            return window.formatCurrency(amount, currency);
        }
        return `${currency} ${parseFloat(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    const CSS = `
        .dm-tabs { display: flex; gap: 0.5rem; margin-bottom: 1.25rem; }
        .dm-tab { flex: 1; padding: 0.7rem 0.5rem; border: 1.5px solid rgba(255,255,255,0.15); border-radius: 10px; background: rgba(255,255,255,0.04); color: #ccc; font-weight: 700; font-size: 0.85rem; cursor: pointer; text-align: center; transition: border-color 0.2s, background 0.2s; }
        .dm-tab:hover { border-color: rgba(255,193,7,0.5); }
        .dm-tab.dm-active { border-color: #ffc107; background: rgba(255,193,7,0.1); color: #ffc107; }
        .dm-pane { display: none; }
        .dm-pane.dm-active { display: block; }
        .dm-tier-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.6rem; }
        .dm-tier { border: 1.5px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 0.8rem 0.5rem; text-align: center; cursor: pointer; background: rgba(255,255,255,0.03); transition: border-color 0.2s, background 0.2s; }
        .dm-tier:hover { border-color: rgba(255,193,7,0.6); }
        .dm-tier.dm-sel { border-color: #ffc107; background: rgba(255,193,7,0.1); }
        .dm-tier-usd { color: #fff; font-weight: 800; font-size: 1.05rem; }
        .dm-tier-price { color: #ffc107; font-size: 0.75rem; font-weight: 600; margin-top: 0.25rem; }
        .dm-tier-note { color: #888; font-size: 0.65rem; margin-top: 0.15rem; }
        .dm-label { color: #999; font-size: 0.8rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 0.5rem; }
        .dm-input { width: 100%; box-sizing: border-box; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,193,7,0.35); border-radius: 8px; color: #ffc107; font-size: 1.05rem; font-weight: 700; padding: 0.8rem 1rem; outline: none; }
        .dm-input:focus { border-color: #ffc107; }
        .dm-hint { color: #888; font-size: 0.78rem; margin: 0.4rem 0 0; }
        .dm-btn { width: 100%; margin-top: 1.25rem; padding: 0.9rem; border: none; border-radius: 10px; background: linear-gradient(135deg, #ffc107, #d4a017); color: #000; font-weight: 800; font-size: 0.95rem; cursor: pointer; letter-spacing: 0.03em; }
        .dm-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .dm-btn-alt { background: rgba(48,252,190,0.12); border: 1px solid #30fcbe; color: #30fcbe; }
        .dm-error { display: none; background: rgba(231,76,60,0.12); border: 1px solid rgba(231,76,60,0.4); border-radius: 8px; color: #ff8a80; font-size: 0.85rem; padding: 0.7rem 0.9rem; margin-top: 1rem; }
        .dm-muted { color: #999; font-size: 0.85rem; line-height: 1.6; }
        .dm-loading { text-align: center; color: #999; padding: 2rem 0; }
        .dm-ref { display: inline-block; background: rgba(255,193,7,0.1); border: 1px dashed rgba(255,193,7,0.5); border-radius: 8px; color: #ffc107; font-family: 'Courier New', monospace; padding: 0.6rem 1rem; margin-top: 0.5rem; font-size: 0.9rem; }
        .dm-await { text-align: center; }
        .dm-await h4 { color: #ffc107; margin: 0.5rem 0; }
        .dm-info { background: rgba(255,193,7,0.06); border: 1px solid rgba(255,193,7,0.2); border-radius: 10px; padding: 0.9rem 1rem; margin-top: 1.25rem; }
        .dm-info ul { color: #ccc; font-size: 0.82rem; padding-left: 1.2rem; margin: 0; line-height: 1.7; }
        #dm-fee-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.85); display: none; align-items: center; justify-content: center; z-index: 999999; padding: 1rem; }
        #dm-fee-overlay.dm-open { display: flex; }
        #dm-fee-modal { background: rgba(20,25,40,0.98); border: 1px solid rgba(255,193,7,0.3); border-radius: 16px; width: 100%; max-width: 460px; max-height: 92vh; overflow-y: auto; color: #e8e8e8; font-family: inherit; box-shadow: 0 12px 48px rgba(0,0,0,0.6); }
        #dm-fee-head { display: flex; justify-content: space-between; align-items: center; padding: 1.25rem 1.5rem; border-bottom: 1px solid rgba(255,193,7,0.2); }
        #dm-fee-head h3 { margin: 0; color: #ffc107; font-size: 1.1rem; }
        #dm-fee-close { background: none; border: none; color: #999; font-size: 1.6rem; cursor: pointer; line-height: 1; padding: 0 4px; }
        #dm-fee-close:hover { color: #fff; }
        #dm-fee-body { padding: 1.5rem; }
        @media (max-width: 480px) { .dm-tier-grid { grid-template-columns: repeat(2, 1fr); } }
    `;

    const state = {
        options: null,      // { tiers, currency }
        loadingPromise: null,
        loadError: null,
        tab: null,          // explicit user choice; null = auto
        selectedTier: null,
        submitting: false,
        pending: null,       // { reference, checkoutUrl, amount, currency, label }
        fee: null            // { fee, withdrawalId, onSuccess, coverTier }
    };

    function el(id) { return document.getElementById(id); }

    function ensureCss() {
        if (el('dm-styles')) return;
        const style = document.createElement('style');
        style.id = 'dm-styles';
        style.textContent = CSS;
        document.head.appendChild(style);
    }

    function mountEl() { return el('deposit-methods'); }

    function fetchOptions() {
        if (state.loadingPromise) return state.loadingPromise;
        const token = getToken();
        if (!token) {
            state.options = null;
            state.loadError = 'Please log in to see instant top-up options.';
            return Promise.resolve();
        }
        state.loadingPromise = (async () => {
            try {
                const res = await fetch(`${getApiBase()}/api/payments/topup-options`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (!res.ok || !Array.isArray(data.tiers) || !data.tiers.length) {
                    throw new Error(data.error || 'No top-up tiers available');
                }
                state.options = data;
                state.loadError = null;
            } catch (e) {
                state.options = null;
                state.loadError = e.message || 'Failed to load top-up options';
            } finally {
                state.loadingPromise = null;
            }
        })();
        return state.loadingPromise;
    }

    function tierCard(t, selectable) {
        const priceLine = t.exact
            ? `<div class="dm-tier-price">${fmt(t.amount, t.currency)}</div>`
            : `<div class="dm-tier-price">≈ ${fmt(t.amount, t.currency)}</div><div class="dm-tier-note">pay USD at checkout</div>`;
        return `
            <div class="dm-tier${state.selectedTier === t.id ? ' dm-sel' : ''}" data-tier="${selectable ? t.id : ''}">
                <div class="dm-tier-usd">${t.label}</div>
                ${priceLine}
            </div>`;
    }

    function render() {
        const mount = mountEl();
        if (!mount) return;
        ensureCss();

        const tiers = (state.options?.tiers || []).filter(t => !t.activationOnly);
        const showTopup = tiers.length > 0;
        const activeTab = state.tab || (showTopup || state.loadingPromise ? 'topup' : 'crypto');

        mount.innerHTML = `
            <div class="dm-tabs">
                ${showTopup || state.loadingPromise ? '<div class="dm-tab' + (activeTab === 'topup' ? ' dm-active' : '') + '" data-tab="topup">💳 Instant Top-Up</div>' : ''}
                <div class="dm-tab${activeTab === 'crypto' ? ' dm-active' : ''}" data-tab="crypto">🪙 Crypto (USDT)</div>
            </div>

            <div class="dm-pane${activeTab === 'topup' ? ' dm-active' : ''}" data-pane="topup"></div>
            <div class="dm-pane${activeTab === 'crypto' ? ' dm-active' : ''}" data-pane="crypto"></div>
        `;

        renderTopupPane();
        renderCryptoPane();

        mount.querySelectorAll('.dm-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                state.tab = tab.dataset.tab;
                if (state.tab === 'topup' && !state.options && !state.loadingPromise) {
                    fetchOptions().then(render);
                }
                render();
            });
        });
    }

    function renderTopupPane() {
        const pane = document.querySelector('[data-pane="topup"]');
        if (!pane) return;

        if (state.pending) { renderAwaiting(pane); return; }

        if (state.loadingPromise) {
            pane.innerHTML = '<div class="dm-loading">Loading top-up options…</div>';
            return;
        }
        if (state.loadError) {
            pane.innerHTML = `<div class="dm-loading" style="color:#ff8a80;">${state.loadError}<br>
                <button class="dm-btn" id="dm-retry" style="max-width:200px; margin:1rem auto 0;">RETRY</button></div>`;
            el('dm-retry')?.addEventListener('click', () => fetchOptions().then(render));
            return;
        }

        const tiers = (state.options?.tiers || []).filter(t => !t.activationOnly);
        const cur = state.options?.currency || getCurrency();

        pane.innerHTML = `
            <p class="dm-label">Choose a top-up amount</p>
            <div class="dm-tier-grid">${tiers.map(t => tierCard(t, true)).join('')}</div>
            <div class="dm-error" id="dm-error"></div>
            <button class="dm-btn" id="dm-deposit" ${state.selectedTier ? '' : 'disabled'}>DEPOSIT</button>
            <div class="dm-info">
                <ul>
                    <li>⚡ Instant checkout — cards, mobile money &amp; more</li>
                    <li>🔐 Credited in ${cur} after payment verification</li>
                    <li>🕒 Usually credited within a few minutes</li>
                </ul>
            </div>
        `;

        pane.querySelectorAll('.dm-tier').forEach(card => {
            card.addEventListener('click', () => {
                if (!card.dataset.tier) return;
                state.selectedTier = card.dataset.tier;
                pane.querySelectorAll('.dm-tier').forEach(c =>
                    c.classList.toggle('dm-sel', c.dataset.tier === state.selectedTier));
                el('dm-deposit').disabled = false;
            });
        });

        el('dm-deposit')?.addEventListener('click', startTopup);
    }

    function renderCryptoPane() {
        const pane = document.querySelector('[data-pane="crypto"]');
        if (!pane) return;

        const cur = getCurrency();
        const limits = (typeof window.getDepositLimits === 'function')
            ? window.getDepositLimits(cur) : { min: 0, max: 0 };

        pane.innerHTML = `
            <p class="dm-label">Amount (${cur})</p>
            <input type="number" id="dm-crypto-amount" class="dm-input" min="${limits.min}" max="${limits.max}" placeholder="Enter amount">
            <p class="dm-hint">Min: ${fmt(limits.min, cur)} | Max: ${fmt(limits.max, cur)}</p>
            <div class="dm-error" id="dm-crypto-error"></div>
            <button class="dm-btn dm-btn-alt" id="dm-crypto-go" style="margin-top:1rem;">CONTINUE WITH USDT</button>
            <div class="dm-info">
                <ul>
                    <li>🪙 USDT on TRC20, BEP20, or ERC20</li>
                    <li>⚡ Tron (TRC20) recommended — lowest fee (~1 USDT)</li>
                    <li>🕒 Manually verified — typically 5–30 minutes</li>
                </ul>
            </div>
        `;

        el('dm-crypto-go').addEventListener('click', () => {
            const amount = parseFloat(el('dm-crypto-amount').value);
            const err = el('dm-crypto-error');
            err.style.display = 'none';
            if (isNaN(amount) || amount < limits.min || amount > limits.max) {
                err.textContent = `Amount must be between ${fmt(limits.min, cur)} and ${fmt(limits.max, cur)}`;
                err.style.display = 'block';
                return;
            }
            const parentModal = el('deposit-modal');
            if (parentModal) parentModal.style.display = 'none';
            if (typeof window.openCryptoDepositModal === 'function') {
                window.openCryptoDepositModal({ presetAmount: amount });
            }
        });
    }

    function renderAwaiting(pane) {
        const p = state.pending;
        pane.innerHTML = `
            <div class="dm-await">
                <h4>Complete your payment</h4>
                <p class="dm-muted">Checkout opened in a new tab. Pay <strong style="color:#ffc107;">${fmt(p.amount, p.currency)}</strong>
                    (${p.label}) to credit <strong>${fmt(p.amount, p.currency)}</strong> to your balance.</p>
                <p class="dm-label" style="margin-top:1rem;">Your reference</p>
                <div class="dm-ref">${p.reference}</div>
                <button class="dm-btn" id="dm-reopen" style="margin-top:1.25rem;">REOPEN CHECKOUT</button>
                <button class="dm-btn dm-btn-alt" id="dm-paid" style="margin-top:0.6rem;">I'VE PAID</button>
                <button class="dm-btn" id="dm-new" style="margin-top:0.6rem; background:none; border:1px solid rgba(255,255,255,0.2); color:#999;">START NEW TOP-UP</button>
                <p class="dm-muted" style="margin-top:0.75rem; font-size:0.78rem;">Your balance updates automatically once our team verifies the payment.</p>
            </div>`;

        el('dm-reopen').addEventListener('click', () => window.open(p.checkoutUrl, '_blank'));
        el('dm-paid').addEventListener('click', notifyPaid);
        el('dm-new').addEventListener('click', () => { state.pending = null; render(); });
    }

    async function notifyPaid() {
        const btn = el('dm-paid');
        btn.disabled = true;
        btn.textContent = 'NOTIFYING…';
        try {
            const meta = getUserMeta();
            const headers = { 'Content-Type': 'application/json' };
            const token = getToken();
            if (token) headers['Authorization'] = `Bearer ${token}`;
            await fetch(`${getApiBase()}/api/support/chat`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    message: `I've completed payment for top-up ${state.pending.reference} (${state.pending.label}, ${fmt(state.pending.amount, state.pending.currency)}). Please verify and credit my account.`,
                    page: window.location.pathname,
                    url: window.location.href,
                    meta
                })
            });
            btn.textContent = '✓ SUPPORT NOTIFIED';
        } catch {
            btn.textContent = "I'VE PAID";
            btn.disabled = false;
        }
    }

    async function postTopup(tierId, withdrawalId) {
        const token = getToken();
        const res = await fetch(`${getApiBase()}/api/payments/topup`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ tierId, withdrawalId: withdrawalId || undefined })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to start top-up');
        return data;
    }

    async function startTopup() {
        if (state.submitting || !state.selectedTier) return;
        const err = el('dm-error');
        err.style.display = 'none';

        const tier = (state.options?.tiers || []).find(t => t.id === state.selectedTier);
        if (!tier) return;

        // Open the tab synchronously so popup blockers allow it.
        const checkoutWin = window.open('about:blank', '_blank');

        state.submitting = true;
        const btn = el('dm-deposit');
        btn.disabled = true;
        btn.textContent = 'STARTING…';

        try {
            const data = await postTopup(tier.id, null);
            if (checkoutWin) checkoutWin.location.href = data.checkoutUrl;
            else window.open(data.checkoutUrl, '_blank');
            state.pending = {
                reference: data.reference,
                checkoutUrl: data.checkoutUrl,
                amount: data.amount,
                currency: data.currency,
                label: data.tier.label
            };
            render();
        } catch (e) {
            if (checkoutWin) checkoutWin.close();
            err.textContent = e.message;
            err.style.display = 'block';
        } finally {
            state.submitting = false;
            if (el('dm-deposit')) {
                el('dm-deposit').disabled = !state.selectedTier;
                el('dm-deposit').textContent = 'DEPOSIT';
            }
        }
    }

    /* ---------- Activation fee overlay ---------- */

    function ensureFeeDom() {
        if (el('dm-fee-overlay')) return;
        ensureCss();
        const overlay = document.createElement('div');
        overlay.id = 'dm-fee-overlay';
        overlay.innerHTML = `
            <div id="dm-fee-modal">
                <div id="dm-fee-head">
                    <h3>Pay Activation Fee</h3>
                    <button id="dm-fee-close" type="button">&times;</button>
                </div>
                <div id="dm-fee-body"><div class="dm-loading">Loading payment options…</div></div>
            </div>`;
        document.body.appendChild(overlay);
        el('dm-fee-close').addEventListener('click', closeTopupForFee);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeTopupForFee();
        });
    }

    function renderFeeOptions() {
        const body = el('dm-fee-body');
        const cur = getCurrency();

        if (state.fee.pending) { renderFeeAwaiting(body); return; }

        if (state.loadingPromise) {
            body.innerHTML = '<div class="dm-loading">Loading payment options…</div>';
            fetchOptions().then(renderFeeOptions);
            return;
        }
        if (state.loadError && !state.options) {
            body.innerHTML = `<div class="dm-loading" style="color:#ff8a80;">${state.loadError}<br>
                <button class="dm-btn" id="dm-fee-retry" style="max-width:200px; margin:1rem auto 0;">RETRY</button></div>
                <button class="dm-btn dm-btn-alt" id="dm-fee-crypto">PAY WITH CRYPTO (USDT)</button>`;
            el('dm-fee-retry').addEventListener('click', async () => { await fetchOptions(); renderFeeOptions(); });
            el('dm-fee-crypto').addEventListener('click', () => {
                closeTopupForFee();
                if (typeof window.openCryptoDepositModal === 'function') {
                    window.openCryptoDepositModal({
                        presetAmount: state.fee.fee,
                        lockAmount: true,
                        withdrawalId: state.fee.withdrawalId,
                        onSuccess: state.fee.onSuccess
                    });
                }
            });
            return;
        }

        const tiers = state.options?.tiers || [];
        const cover = tiers.find(t => t.amount >= state.fee.fee);

        body.innerHTML = `
            <p class="dm-muted">Pay the activation fee of <strong style="color:#ffc107;">${fmt(state.fee.fee, cur)}</strong>
                to release your withdrawal.</p>
            ${cover ? `
                <p class="dm-label" style="margin-top:1.25rem;">Instant top-up ${cover.label}</p>
                ${tierCard(cover, false)}
                <div class="dm-error" id="dm-fee-error"></div>
                <button class="dm-btn" id="dm-fee-selar">PAY ${fmt(cover.amount, cover.currency)} VIA INSTANT TOP-UP</button>
            ` : `
                <p class="dm-muted" style="margin-top:1rem; color:#ffa726;">The fee exceeds our largest top-up tier — please pay with crypto.</p>
            `}
            <button class="dm-btn dm-btn-alt" id="dm-fee-crypto" style="margin-top:${cover ? '0.6rem' : '1.25rem'};">PAY WITH CRYPTO (USDT)</button>
        `;

        if (cover) {
            el('dm-fee-selar').addEventListener('click', () => startFeeTopup(cover));
        }
        el('dm-fee-crypto').addEventListener('click', () => {
            closeTopupForFee();
            if (typeof window.openCryptoDepositModal === 'function') {
                window.openCryptoDepositModal({
                    presetAmount: state.fee.fee,
                    lockAmount: true,
                    withdrawalId: state.fee.withdrawalId,
                    onSuccess: state.fee.onSuccess
                });
            }
        });
    }

    function renderFeeAwaiting(body) {
        const p = state.fee.pending;
        body.innerHTML = `
            <div class="dm-await">
                <h4>Complete your payment</h4>
                <p class="dm-muted">Pay <strong style="color:#ffc107;">${fmt(p.amount, p.currency)}</strong> (${p.label})
                    in the opened tab to release your withdrawal.</p>
                <div class="dm-ref">${p.reference}</div>
                <button class="dm-btn" id="dm-fee-reopen" style="margin-top:1.25rem;">REOPEN CHECKOUT</button>
                <button class="dm-btn dm-btn-alt" id="dm-fee-paid" style="margin-top:0.6rem;">I'VE PAID</button>
            </div>`;

        el('dm-fee-reopen').addEventListener('click', () => window.open(p.checkoutUrl, '_blank'));
        el('dm-fee-paid').addEventListener('click', async () => {
            const btn = el('dm-fee-paid');
            btn.disabled = true;
            btn.textContent = 'NOTIFYING…';
            try {
                const meta = getUserMeta();
                const headers = { 'Content-Type': 'application/json' };
                const token = getToken();
                if (token) headers['Authorization'] = `Bearer ${token}`;
                await fetch(`${getApiBase()}/api/support/chat`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        message: `I've paid the activation fee ${p.reference} (${p.label}). Please verify and release my withdrawal.`,
                        page: window.location.pathname,
                        url: window.location.href,
                        meta
                    })
                });
                btn.textContent = '✓ SUPPORT NOTIFIED';
            } catch {
                btn.textContent = "I'VE PAID";
                btn.disabled = false;
            }
            if (typeof state.fee.onSuccess === 'function') state.fee.onSuccess();
        });
    }

    async function startFeeTopup(tier) {
        const err = el('dm-fee-error');
        err.style.display = 'none';

        const checkoutWin = window.open('about:blank', '_blank');
        const btn = el('dm-fee-selar');
        btn.disabled = true;
        btn.textContent = 'STARTING…';

        try {
            const data = await postTopup(tier.id, state.fee.withdrawalId);
            if (checkoutWin) checkoutWin.location.href = data.checkoutUrl;
            else window.open(data.checkoutUrl, '_blank');
            state.fee.pending = {
                reference: data.reference,
                checkoutUrl: data.checkoutUrl,
                amount: data.amount,
                currency: data.currency,
                label: data.tier.label
            };
            renderFeeOptions();
        } catch (e) {
            if (checkoutWin) checkoutWin.close();
            err.textContent = e.message;
            err.style.display = 'block';
            btn.disabled = false;
            btn.textContent = `PAY ${fmt(tier.amount, tier.currency)} VIA INSTANT TOP-UP`;
        }
    }

    async function openTopupForFee(opts = {}) {
        ensureFeeDom();
        state.fee = {
            fee: parseFloat(opts.fee) || 0,
            withdrawalId: opts.withdrawalId || null,
            onSuccess: opts.onSuccess || null,
            pending: null
        };

        el('dm-fee-overlay').classList.add('dm-open');
        document.body.style.overflow = 'hidden';
        el('dm-fee-body').innerHTML = '<div class="dm-loading">Loading payment options…</div>';

        if (!state.options) {
            await fetchOptions();
        }
        renderFeeOptions();
    }

    function closeTopupForFee() {
        el('dm-fee-overlay')?.classList.remove('dm-open');
        document.body.style.overflow = '';
    }

    /* ---------- Init ---------- */

    function init() {
        const mount = mountEl();
        if (!mount) return;

        ensureCss();
        render();
        fetchOptions().then(render);

        // Re-fetch tiers when the parent modal/section is opened (e.g. after login).
        const watchTarget = mount.closest('.modal, .content-section') || mount;
        const observer = new MutationObserver(() => {
            const visible = watchTarget.offsetParent !== null ||
                getComputedStyle(watchTarget).display !== 'none';
            if (visible && !state.options && !state.loadingPromise) {
                fetchOptions().then(render);
            }
        });
        observer.observe(watchTarget, { attributes: true, attributeFilter: ['style', 'class'] });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.openTopupForFee = openTopupForFee;
    window.closeTopupForFee = closeTopupForFee;
})();
