/**
 * Selar Instant Top-Up tiers.
 *
 * Static config — no DB, no admin UI. Edit this file and redeploy to
 * change tiers, links, or per-currency prices.
 *
 * Each tier maps to one Selar product. `link` is NEVER sent to the client;
 * the backend only returns it inside a checkoutUrl after creating a
 * pending transaction (see routes/payments.js POST /topup).
 *
 * Optional `prices` map: { KES: 650 } — when set for the user's currency,
 * the user sees and is credited that exact local amount. Currencies
 * without a configured price fall back to USD x exchange rate and the
 * user pays USD at Selar checkout.
 */

const ExchangeRateService = require('../services/ExchangeRateService');

const SELAR_TIERS = [
    {
        id: 'tier-5',
        label: '$5',
        usdAmount: 5,
        link: 'https://selar.com/6981666op4',
        prices: {},
        activationOnly: true // below $10 min deposit — activation fees only
    },
    {
        id: 'tier-10',
        label: '$10',
        usdAmount: 10,
        link: 'https://selar.com/96q9086361',
        prices: {}
    },
    {
        id: 'tier-25',
        label: '$25',
        usdAmount: 25,
        link: 'https://selar.com/9f9md7981f',
        prices: {}
    },
    {
        id: 'tier-50',
        label: '$50',
        usdAmount: 50,
        link: 'https://selar.com/6y641h5742',
        prices: {}
    },
    {
        id: 'tier-100',
        label: '$100',
        usdAmount: 100,
        link: 'https://selar.com/76743h0m37',
        prices: {}
    },
    {
        id: 'tier-250',
        label: '$250',
        usdAmount: 250,
        link: 'https://selar.com/046g0oz2u7',
        prices: {}
    }
];

function getTier(id) {
    return SELAR_TIERS.find(t => t.id === id) || null;
}

/**
 * Resolve what a user pays/is credited for a tier in their currency.
 * @param {object} tier - entry from SELAR_TIERS
 * @param {string} currency - ISO currency code
 * @returns {Promise<{amount:number, currency:string, usdAmount:number, exact:boolean}|null>}
 *   exact=true  -> configured local price (user pays & is credited that amount)
 *   exact=false -> USD x live rate fallback (user pays USD at Selar, credited local equiv)
 *   null        -> tier cannot be priced for this currency
 */
async function resolveTierPrice(tier, currency) {
    if (!tier) return null;
    const cur = (currency || 'USD').toUpperCase();

    const local = tier.prices && tier.prices[cur];
    if (typeof local === 'number' && local > 0) {
        return { amount: local, currency: cur, usdAmount: tier.usdAmount, exact: true };
    }

    const converted = await ExchangeRateService.convertFromUSD(tier.usdAmount, cur);
    if (typeof converted === 'number' && converted > 0) {
        return { amount: converted, currency: cur, usdAmount: tier.usdAmount, exact: false };
    }
    return null;
}

module.exports = { SELAR_TIERS, getTier, resolveTierPrice };
