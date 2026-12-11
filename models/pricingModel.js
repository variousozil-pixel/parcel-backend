// models/pricingModel.js
// MODEL (MVC): SQL for the pricing_rules table only.

const { db } = require('../db');

async function findAll() {
    const [rows] = await db.query('SELECT id, rule_key, label, amount FROM pricing_rules ORDER BY id');
    return rows;
}

// Returns { zone_far: 70, weight_0_2: 0, ... } for utils/pricing.js
async function getRulesMap() {
    const rows = await findAll();
    const rules = {};
    for (const row of rows) rules[row.rule_key] = Number(row.amount);
    return rules;
}

// Insert the rule, or update it if that rule_key already exists (rule_key is UNIQUE).
async function upsert(ruleKey, label, amount) {
    await db.query(
        `INSERT INTO pricing_rules (rule_key, label, amount) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE label = VALUES(label), amount = VALUES(amount)`,
        [ruleKey, label, amount]
    );
}

async function remove(ruleKey) {
    const [result] = await db.query('DELETE FROM pricing_rules WHERE rule_key = ?', [ruleKey]);
    return result.affectedRows;
}

module.exports = { findAll, getRulesMap, upsert, remove };
