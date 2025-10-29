const STORAGE_KEY = 'jewelry-inventory';
const CASHIER_STORAGE_KEY = 'jewelry-cashier-log';
const defaultStorage = typeof window !== 'undefined' ? window.localStorage : null;

const DEFAULT_ITEMS = [
  {
    id: 'J2024-001',
    name: '祖母绿铂金项链',
    category: '项链',
    ownership: '自营',
    status: '在售',
    price: 68000,
    cost: 42800,
    appraisal: 'GIA 证书 #15230',
    weight: '18K 铂金 / 12.6g',
    description: '主石 1.8ct 祖母绿，配钻 0.36ct，设计灵感源自浪漫海浪。',
    images: [
      'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1516632664305-eda5e17b1b49?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?auto=format&fit=crop&w=900&q=80'
    ],
    history: []
  },
  {
    id: 'J2024-012',
    name: '星轨蓝宝石戒指',
    category: '戒指',
    ownership: '联营',
    status: '在售',
    price: 32000,
    cost: 19600,
    appraisal: 'NGTC #88931',
    weight: '18K 白金 / 7.2g',
    description: '中宝石 1.2ct 缅甸蓝宝石，六爪镶嵌搭配星轨造型戒壁。',
    images: [
      'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1475180098004-ca77a66827be?auto=format&fit=crop&w=900&q=80'
    ],
    history: []
  },
  {
    id: 'J2024-025',
    name: '晨曦珍珠耳环',
    category: '耳饰',
    ownership: '自营',
    status: '在售',
    price: 18600,
    cost: 9900,
    appraisal: '店内质检编号 #PE-24-09',
    weight: '18K 金 / 5.9g',
    description: '两颗 10mm 南洋金珠，配合渐变色珐琅花瓣，适合礼宴佩戴。',
    images: [
      'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?auto=format&fit=crop&w=900&q=80'
    ],
    history: []
  }
];

const STATUSES = [
  { value: '在售', label: '在售' },
  { value: '已售', label: '已售' },
  { value: '退回', label: '退回' }
];

const safeParse = (content, fallback) => {
  try {
    return content ? JSON.parse(content) : fallback;
  } catch (error) {
    console.warn('无法解析存储数据，使用默认值', error);
    return fallback;
  }
};

export class InventoryStore {
  constructor(storage = defaultStorage) {
    this.storage = storage;
    this.items = [];
    this.cashierLog = [];
    this._load();
  }

  getStatuses() {
    return STATUSES.slice();
  }

  getItems() {
    return this.items.map((item) => ({ ...item }));
  }

  getItemById(id) {
    return this.items.find((item) => item.id === id) ?? null;
  }

  getCashierLog(itemId) {
    if (!itemId) {
      return this.cashierLog.slice();
    }
    return this.cashierLog.filter((entry) => entry.itemId === itemId);
  }

  updateItem(id, updates, { operator = '系统' } = {}) {
    const item = this.getItemById(id);
    if (!item) return null;

    const changes = Object.entries(updates).reduce((acc, [key, value]) => {
      if (value !== undefined && value !== item[key]) {
        acc.push({ field: key, from: item[key], to: value });
        item[key] = value;
      }
      return acc;
    }, []);

    if (changes.length > 0) {
      this._recordHistory(item, {
        type: '字段调整',
        operator,
        changes,
        timestamp: new Date().toISOString()
      });
      this._persist();
    }

    return { ...item };
  }

  updateStatus(id, newStatus, { operator = '系统', note = '' } = {}) {
    const item = this.getItemById(id);
    if (!item || item.status === newStatus) return null;

    const allowedStatuses = STATUSES.map((status) => status.value);
    if (!allowedStatuses.includes(newStatus)) return null;

    const previousStatus = item.status;
    item.status = newStatus;

    this._recordHistory(item, {
      type: '状态变更',
      operator,
      note,
      changes: [
        {
          field: 'status',
          from: previousStatus,
          to: newStatus
        }
      ],
      timestamp: new Date().toISOString()
    });

    if (newStatus === '已售') {
      this._appendCashierLog({
        itemId: id,
        action: 'sale',
        amount: item.price,
        operator,
        timestamp: new Date().toISOString()
      });
    }

    if (newStatus === '退回') {
      this._appendCashierLog({
        itemId: id,
        action: 'refund',
        amount: item.price,
        operator,
        timestamp: new Date().toISOString()
      });
    }

    this._persist();
    return { ...item };
  }

  getFilterOptions() {
    const categories = new Set(['全部']);
    const ownerships = new Set(['全部']);

    this.items.forEach((item) => {
      categories.add(item.category);
      ownerships.add(item.ownership);
    });

    return {
      categories: Array.from(categories),
      ownerships: Array.from(ownerships),
      statuses: ['全部', ...STATUSES.map((status) => status.value)]
    };
  }

  _load() {
    if (!this.storage) {
      this.items = DEFAULT_ITEMS.map((item) => ({ ...item, history: [] }));
      return;
    }

    const stored = safeParse(this.storage.getItem(STORAGE_KEY), null);
    if (!stored || !Array.isArray(stored.items)) {
      this.items = DEFAULT_ITEMS.map((item) => ({ ...item, history: [] }));
      this._persist();
    } else {
      this.items = stored.items;
    }

    const cashierStored = safeParse(this.storage.getItem(CASHIER_STORAGE_KEY), []);
    this.cashierLog = Array.isArray(cashierStored) ? cashierStored : [];
  }

  _persist() {
    if (!this.storage) return;

    const payload = { items: this.items };
    this.storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    this.storage.setItem(CASHIER_STORAGE_KEY, JSON.stringify(this.cashierLog));
  }

  _recordHistory(item, entry) {
    if (!Array.isArray(item.history)) {
      item.history = [];
    }
    item.history.unshift(entry);
  }

  _appendCashierLog(entry) {
    this.cashierLog.unshift(entry);
  }
}

export function formatCurrency(amount) {
  if (typeof amount !== 'number') return amount;
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY'
  }).format(amount);
}

export function formatDateTime(value) {
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));
}
