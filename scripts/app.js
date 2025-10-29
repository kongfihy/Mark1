import { InventoryStore, formatCurrency, formatDateTime } from './store.js';

const store = new InventoryStore();
const state = {
  search: '',
  category: '全部',
  ownership: '全部',
  status: '全部',
  activeItemId: null,
  carouselIndex: 0
};

const inventoryView = document.getElementById('inventoryView');
const detailView = document.getElementById('detailView');
const inventoryContainer = document.getElementById('inventoryContainer');
const cardTemplate = document.getElementById('inventoryCardTemplate');
const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const ownershipFilter = document.getElementById('ownershipFilter');
const statusFilter = document.getElementById('statusFilter');

function init() {
  populateFilters();
  bindFilterEvents();
  window.addEventListener('hashchange', handleRouteChange);
  handleRouteChange();
}

function populateFilters() {
  const { categories, ownerships, statuses } = store.getFilterOptions();

  fillSelect(categoryFilter, categories);
  fillSelect(ownershipFilter, ownerships);
  fillSelect(statusFilter, statuses);

  categoryFilter.value = state.category;
  ownershipFilter.value = state.ownership;
  statusFilter.value = state.status;
}

function fillSelect(select, options) {
  select.innerHTML = '';
  options.forEach((option) => {
    const element = document.createElement('option');
    element.value = option;
    element.textContent = option;
    select.appendChild(element);
  });
}

function bindFilterEvents() {
  searchInput.addEventListener('input', (event) => {
    state.search = event.target.value.trim();
    renderInventory();
  });

  categoryFilter.addEventListener('change', (event) => {
    state.category = event.target.value;
    renderInventory();
  });

  ownershipFilter.addEventListener('change', (event) => {
    state.ownership = event.target.value;
    renderInventory();
  });

  statusFilter.addEventListener('change', (event) => {
    state.status = event.target.value;
    renderInventory();
  });
}

function handleRouteChange() {
  const hash = window.location.hash;
  if (hash.startsWith('#detail/')) {
    const [, id] = hash.split('/');
    state.activeItemId = id;
    renderDetail(id);
  } else {
    state.activeItemId = null;
    renderInventory();
    switchToInventoryView();
  }
}

function renderInventory() {
  const items = store.getItems();
  const filtered = items.filter((item) => applyFilters(item, state));

  inventoryContainer.innerHTML = '';

  if (filtered.length === 0) {
    inventoryContainer.innerHTML = '<p class="empty-message">暂无符合条件的库存。</p>';
    return;
  }

  filtered.forEach((item) => {
    const card = createInventoryCard(item);
    inventoryContainer.appendChild(card);
  });
}

function applyFilters(item, { search, category, ownership, status }) {
  const searchText = search.toLowerCase();
  const matchesSearch =
    !searchText ||
    (item.name ?? '').toLowerCase().includes(searchText) ||
    (item.id ?? '').toLowerCase().includes(searchText) ||
    (item.description && item.description.toLowerCase().includes(searchText));

  const matchesCategory = category === '全部' || item.category === category;
  const matchesOwnership = ownership === '全部' || item.ownership === ownership;
  const matchesStatus = status === '全部' || item.status === status;

  return matchesSearch && matchesCategory && matchesOwnership && matchesStatus;
}

function createInventoryCard(item) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const image = card.querySelector('img');
  const title = card.querySelector('.card-title');
  const metaList = card.querySelector('.card-meta');
  const statusBadge = card.querySelector('.status-badge');

  image.src = item.images?.[0] ?? '';
  image.alt = `${item.name} 图片`;
  title.textContent = item.name;
  statusBadge.textContent = item.status;
  statusBadge.dataset.status = item.status;

  metaList.innerHTML = '';
  addMeta(metaList, '编号', item.id);
  addMeta(metaList, '类别', item.category);
  addMeta(metaList, '归属', item.ownership);
  addMeta(metaList, '定价', formatCurrency(item.price));

  const openDetail = () => {
    window.location.hash = `#detail/${item.id}`;
  };

  card.addEventListener('click', openDetail);
  card.addEventListener('keypress', (event) => {
    if (event.key === 'Enter') {
      openDetail();
    }
  });

  return card;
}

function addMeta(list, label, value) {
  const term = document.createElement('dt');
  term.textContent = label;
  const detail = document.createElement('dd');
  detail.textContent = value;
  list.appendChild(term);
  list.appendChild(detail);
}

function renderDetail(id) {
  const item = store.getItemById(id);
  if (!item) {
    detailView.innerHTML = '<p class="empty-message">未找到该商品。</p>';
    switchToDetailView();
    return;
  }

  state.carouselIndex = 0;
  detailView.innerHTML = '';

  const container = document.createElement('div');
  container.className = 'detail-container';

  container.appendChild(createDetailHeader(item));
  container.appendChild(createDetailContent(item));
  container.appendChild(createDetailHistory(item));
  container.appendChild(createDetailCashier(item));

  detailView.appendChild(container);
  switchToDetailView();
}

function createDetailHeader(item) {
  const header = document.createElement('div');
  header.className = 'detail-header';

  const backButton = document.createElement('button');
  backButton.className = 'ghost-button';
  backButton.textContent = '返回库存';
  backButton.addEventListener('click', () => {
    window.location.hash = '#inventory';
  });

  const title = document.createElement('h2');
  title.textContent = `${item.name} · ${item.id}`;

  const actions = document.createElement('div');
  actions.className = 'detail-actions';

  const statusSelect = document.createElement('select');
  store.getStatuses().forEach((option) => {
    const opt = document.createElement('option');
    opt.value = option.value;
    opt.textContent = option.label;
    opt.selected = option.value === item.status;
    statusSelect.appendChild(opt);
  });

  const noteInput = document.createElement('input');
  noteInput.type = 'text';
  noteInput.placeholder = '备注（可选）';

  const updateButton = document.createElement('button');
  updateButton.className = 'primary-button';
  updateButton.textContent = '更新状态';
  updateButton.addEventListener('click', () => {
    store.updateStatus(item.id, statusSelect.value, {
      operator: '店员',
      note: noteInput.value
    });
    renderDetail(item.id);
  });

  actions.append(statusSelect, noteInput, updateButton);
  header.append(backButton, title, actions);

  return header;
}

function createDetailContent(item) {
  const content = document.createElement('div');
  content.className = 'detail-body';

  const carousel = createCarousel(item);
  const info = createInfoPanel(item);

  content.append(carousel, info);
  return content;
}

function createCarousel(item) {
  const wrapper = document.createElement('div');
  wrapper.className = 'carousel';

  const images = Array.isArray(item.images) && item.images.length ? item.images : [''];
  const total = images.length;
  state.carouselIndex = Math.min(state.carouselIndex, total - 1);

  const image = document.createElement('img');
  image.alt = `${item.name} 详情图`;
  image.src = images[state.carouselIndex];

  const controls = document.createElement('div');
  controls.className = 'carousel-controls';

  const prev = document.createElement('button');
  prev.textContent = '上一张';
  prev.addEventListener('click', () => {
    state.carouselIndex = (state.carouselIndex - 1 + total) % total;
    image.src = images[state.carouselIndex];
  });

  const next = document.createElement('button');
  next.textContent = '下一张';
  next.addEventListener('click', () => {
    state.carouselIndex = (state.carouselIndex + 1) % total;
    image.src = images[state.carouselIndex];
  });

  if (total <= 1) {
    prev.disabled = true;
    next.disabled = true;
  }

  controls.append(prev, next);
  wrapper.append(image, controls);
  return wrapper;
}

function createInfoPanel(item) {
  const panel = document.createElement('div');
  panel.className = 'info-panel';

  const list = document.createElement('dl');
  list.className = 'info-list';

  addMeta(list, '类别', item.category);
  addMeta(list, '归属', item.ownership);
  addMeta(list, '定价', formatCurrency(item.price));
  addMeta(list, '成本', formatCurrency(item.cost));
  addMeta(list, '重量', item.weight);
  addMeta(list, '鉴定', item.appraisal);
  addMeta(list, '当前状态', item.status);

  const description = document.createElement('p');
  description.className = 'description';
  description.textContent = item.description ?? '暂无描述';

  const form = document.createElement('form');
  form.className = 'edit-form';
  form.innerHTML = `
    <h3>字段编辑</h3>
    <label>
      名称
      <input name="name" value="${item.name}" required />
    </label>
    <label>
      定价 (CNY)
      <input type="number" name="price" min="0" step="100" value="${item.price}" required />
    </label>
    <label>
      归属
      <input name="ownership" value="${item.ownership}" required />
    </label>
    <label>
      描述
      <textarea name="description" rows="3">${item.description ?? ''}</textarea>
    </label>
    <button type="submit" class="primary-button">保存调整</button>
  `;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const updates = {
      name: formData.get('name').trim(),
      price: Number(formData.get('price')),
      ownership: formData.get('ownership').trim(),
      description: formData.get('description').trim()
    };
    store.updateItem(item.id, updates, { operator: '店员' });
    renderDetail(item.id);
  });

  panel.append(list, description, form);
  return panel;
}

function createDetailHistory(item) {
  const section = document.createElement('section');
  section.className = 'detail-section';

  const title = document.createElement('h3');
  title.textContent = '历史记录';

  const list = document.createElement('ul');
  list.className = 'history-list';

  if (!item.history?.length) {
    const empty = document.createElement('li');
    empty.textContent = '暂无历史记录。';
    list.appendChild(empty);
  } else {
    item.history.forEach((entry) => {
      const li = document.createElement('li');
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      li.innerHTML = `
        <div class="history-header">
          <strong>${entry.type}</strong>
          <span>${formatDateTime(entry.timestamp)}</span>
        </div>
        <div class="history-meta">由 ${entry.operator || '系统'} 触发${entry.note ? ` · 备注：${entry.note}` : ''}</div>
        <ul class="history-changes">
          ${changes
            .map(
              (change) => `
                <li>
                  <span>${change.field}</span>
                  <span>${change.from ?? '—'} → ${change.to ?? '—'}</span>
                </li>
              `
            )
            .join('')}
        </ul>
      `;
      list.appendChild(li);
    });
  }

  section.append(title, list);
  return section;
}

function createDetailCashier(item) {
  const section = document.createElement('section');
  section.className = 'detail-section';

  const title = document.createElement('h3');
  title.textContent = '收银联动记录';

  const list = document.createElement('ul');
  list.className = 'history-list';

  const logs = store.getCashierLog(item.id);

  if (!logs.length) {
    const empty = document.createElement('li');
    empty.textContent = '暂无收银联动信息。';
    list.appendChild(empty);
  } else {
    logs.forEach((log) => {
      const li = document.createElement('li');
      const actionLabel = log.action === 'sale' ? '销售完成' : '退回处理';
      li.innerHTML = `
        <div class="history-header">
          <strong>${actionLabel}</strong>
          <span>${formatDateTime(log.timestamp)}</span>
        </div>
        <div class="history-meta">金额：${formatCurrency(log.amount)} · 操作人：${log.operator}</div>
      `;
      list.appendChild(li);
    });
  }

  section.append(title, list);
  return section;
}

function switchToInventoryView() {
  inventoryView.classList.remove('hidden');
  detailView.classList.add('hidden');
}

function switchToDetailView() {
  inventoryView.classList.add('hidden');
  detailView.classList.remove('hidden');
}

init();
