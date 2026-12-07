<script>
  import { onMount } from 'svelte';
  import { api, getToken, setToken, getUser, setUser, API } from './lib.js';

  let token = getToken();
  let currentUser = getUser();
  let tab = 'auth';
  let error = '';
  let notice = '';

  // auth form
  let mode = 'login';
  let name = '';
  let email = '';
  let password = '';

  // data
  let users = [];
  let categories = [];
  let products = [];
  let orders = [];

  // forms
  let userForm = { id: null, name: '', email: '', phone: '', address: '' };
  let catForm = { id: null, name: '', description: '' };
  let prodForm = { id: null, name: '', price: '', stock: '', categoryId: '', description: '' };
  let orderForm = { id: null, userId: '', productId: '', quantity: 1, status: 'pending' };

  function resetNotice() { error = ''; notice = ''; }

  async function handleAuth() {
    resetNotice();
    try {
      if (mode === 'register') {
        await api('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) });
        notice = 'Registrasi berhasil. Silakan login.';
        mode = 'login';
        password = '';
      } else {
        const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
        token = data.token;
        currentUser = data.user;
        setToken(token);
        setUser(currentUser);
        notice = 'Login berhasil.';
        password = '';
        await loadAll();
        tab = 'users';
      }
    } catch (e) { error = e.message; }
  }

  function logout() {
    token = '';
    currentUser = null;
    setToken('');
    setUser(null);
    users = []; categories = []; products = []; orders = [];
    tab = 'auth';
    notice = 'Logout.';
  }

  async function loadAll() {
    if (!getToken()) return;
    await Promise.all([loadUsers(), loadCategories(), loadProducts(), loadOrders()].map(p => p.catch(e => { error = e.message; })));
  }

  async function loadUsers() { users = await api('/users'); }
  async function loadCategories() { categories = await api('/categories'); }
  async function loadProducts() { products = await api('/products'); }
  async function loadOrders() { orders = await api('/orders'); }

  // generic helpers
  function editRow(formName, row) {
    if (formName === 'user') userForm = { id: row.id, name: row.name, email: row.email, phone: row.phone || '', address: row.address || '' };
    if (formName === 'cat') catForm = { id: row.id, name: row.name, description: row.description || '' };
    if (formName === 'prod') prodForm = { id: row.id, name: row.name, price: row.price, stock: row.stock, categoryId: row.category_id || '', description: row.description || '' };
    if (formName === 'order') orderForm = { id: row.id, userId: row.user_id, productId: row.product_id, quantity: row.quantity, status: row.status };
  }

  async function saveUser() {
    resetNotice();
    try {
      const body = { name: userForm.name, email: userForm.email, phone: userForm.phone, address: userForm.address };
      if (userForm.id) await api(`/users/${userForm.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/users', { method: 'POST', body: JSON.stringify(body) });
      userForm = { id: null, name: '', email: '', phone: '', address: '' };
      await loadUsers();
      notice = 'User disimpan.';
    } catch (e) { error = e.message; }
  }
  async function deleteUser(id) { resetNotice(); try { await api(`/users/${id}`, { method: 'DELETE' }); await loadUsers(); } catch (e) { error = e.message; } }

  async function saveCategory() {
    resetNotice();
    try {
      const body = { name: catForm.name, description: catForm.description };
      if (catForm.id) await api(`/categories/${catForm.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/categories', { method: 'POST', body: JSON.stringify(body) });
      catForm = { id: null, name: '', description: '' };
      await loadCategories();
      notice = 'Kategori disimpan.';
    } catch (e) { error = e.message; }
  }
  async function deleteCategory(id) { resetNotice(); try { await api(`/categories/${id}`, { method: 'DELETE' }); await loadCategories(); } catch (e) { error = e.message; } }

  async function saveProduct() {
    resetNotice();
    try {
      const body = { name: prodForm.name, price: Number(prodForm.price), stock: Number(prodForm.stock || 0), categoryId: prodForm.categoryId ? Number(prodForm.categoryId) : null, description: prodForm.description };
      if (prodForm.id) await api(`/products/${prodForm.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/products', { method: 'POST', body: JSON.stringify(body) });
      prodForm = { id: null, name: '', price: '', stock: '', categoryId: '', description: '' };
      await loadProducts();
      notice = 'Produk disimpan.';
    } catch (e) { error = e.message; }
  }
  async function deleteProduct(id) { resetNotice(); try { await api(`/products/${id}`, { method: 'DELETE' }); await loadProducts(); } catch (e) { error = e.message; } }

  async function saveOrder() {
    resetNotice();
    try {
      if (orderForm.id) {
        await api(`/orders/${orderForm.id}`, { method: 'PUT', body: JSON.stringify({ quantity: Number(orderForm.quantity), status: orderForm.status }) });
      } else {
        await api('/orders', { method: 'POST', body: JSON.stringify({ userId: Number(orderForm.userId), productId: Number(orderForm.productId), quantity: Number(orderForm.quantity) }) });
      }
      orderForm = { id: null, userId: '', productId: '', quantity: 1, status: 'pending' };
      await loadOrders();
      notice = 'Order disimpan.';
    } catch (e) { error = e.message; }
  }
  async function deleteOrder(id) { resetNotice(); try { await api(`/orders/${id}`, { method: 'DELETE' }); await loadOrders(); } catch (e) { error = e.message; } }

  function fmtMoney(v) { return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(Number(v || 0)); }

  onMount(() => { if (token) loadAll(); });
</script>

<header>
  <h1>Microservice Demo</h1>
  <p>API Gateway: {API} · 5 service independen (Auth, User, Product, Order, Category) + SQLite</p>
</header>

<main>
  {#if error}<div class="card error">{error}</div>{/if}
  {#if notice}<div class="card ok">{notice}</div>{/if}

  <div class="card">
    <div class="row" style="justify-content: space-between; align-items: center;">
      <div>
        {#if currentUser}
          <span class="pill">Login sebagai {currentUser.name} ({currentUser.email})</span>
        {:else}
          <span class="pill">Belum login</span>
        {/if}
      </div>
      <div>
        {#if currentUser}
          <button class="secondary" on:click={logout}>Logout</button>
        {/if}
      </div>
    </div>
  </div>

  <nav class="card">
    <button class:secondary={tab!=='auth'} on:click={() => tab='auth'}>Auth</button>
    <button class:secondary={tab!=='users'} on:click={() => tab='users'} disabled={!token}>Users</button>
    <button class:secondary={tab!=='categories'} on:click={() => tab='categories'} disabled={!token}>Categories</button>
    <button class:secondary={tab!=='products'} on:click={() => tab='products'} disabled={!token}>Products</button>
    <button class:secondary={tab!=='orders'} on:click={() => tab='orders'} disabled={!token}>Orders</button>
    <span class="muted" style="margin-left:8px;">{token ? 'Token aktif' : 'Login dulu untuk akses CRUD'}</span>
  </nav>

  {#if tab === 'auth'}
    <div class="card">
      <h3>{mode === 'login' ? 'Login' : 'Register'}</h3>
      <div class="row">
        {#if mode === 'register'}
          <label>Nama<input bind:value={name} placeholder="Nama" /></label>
        {/if}
        <label>Email<input bind:value={email} placeholder="email@contoh.com" /></label>
        <label>Password<input type="password" bind:value={password} placeholder="password" /></label>
        <button on:click={handleAuth}>{mode === 'login' ? 'Login' : 'Register'}</button>
        <button class="secondary" on:click={() => { mode = mode === 'login' ? 'register' : 'login'; resetNotice(); }}>
          {mode === 'login' ? 'Buat akun' : 'Sudah punya akun'}
        </button>
      </div>
      <p class="muted">Auth-service menerbitkan JWT; service lain memverifikasi token yang sama.</p>
    </div>
  {/if}

  {#if tab === 'users' && token}
    <div class="card">
      <h3>Users (user-service :3002)</h3>
      <div class="row">
        <label>Nama<input bind:value={userForm.name} /></label>
        <label>Email<input bind:value={userForm.email} /></label>
        <label>Phone<input bind:value={userForm.phone} /></label>
        <label>Address<input bind:value={userForm.address} /></label>
        <button on:click={saveUser}>{userForm.id ? 'Update' : 'Tambah'}</button>
        {#if userForm.id}<button class="secondary" on:click={() => userForm = {id:null,name:'',email:'',phone:'',address:''}}>Batal</button>{/if}
      </div>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>ID</th><th>Nama</th><th>Email</th><th>Phone</th><th>Address</th><th>Aksi</th></tr></thead>
        <tbody>
          {#each users as u}
            <tr>
              <td>{u.id}</td><td>{u.name}</td><td>{u.email}</td><td>{u.phone || '-'}</td><td>{u.address || '-'}</td>
              <td>
                <button class="secondary" on:click={() => editRow('user', u)}>Edit</button>
                <button class="danger" on:click={() => deleteUser(u.id)}>Hapus</button>
              </td>
            </tr>
          {/each}
          {#if users.length === 0}<tr><td colspan="6" class="muted">Belum ada data.</td></tr>{/if}
        </tbody>
      </table>
    </div>
  {/if}

  {#if tab === 'categories' && token}
    <div class="card">
      <h3>Categories (category-service :3005)</h3>
      <div class="row">
        <label>Nama<input bind:value={catForm.name} /></label>
        <label>Deskripsi<input bind:value={catForm.description} style="min-width:260px" /></label>
        <button on:click={saveCategory}>{catForm.id ? 'Update' : 'Tambah'}</button>
        {#if catForm.id}<button class="secondary" on:click={() => catForm = {id:null,name:'',description:''}}>Batal</button>{/if}
      </div>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>ID</th><th>Nama</th><th>Deskripsi</th><th>Aksi</th></tr></thead>
        <tbody>
          {#each categories as c}
            <tr>
              <td>{c.id}</td><td>{c.name}</td><td>{c.description || '-'}</td>
              <td><button class="secondary" on:click={() => editRow('cat', c)}>Edit</button> <button class="danger" on:click={() => deleteCategory(c.id)}>Hapus</button></td>
            </tr>
          {/each}
          {#if categories.length === 0}<tr><td colspan="4" class="muted">Belum ada data.</td></tr>{/if}
        </tbody>
      </table>
    </div>
  {/if}

  {#if tab === 'products' && token}
    <div class="card">
      <h3>Products (product-service :3003)</h3>
      <div class="row">
        <label>Nama<input bind:value={prodForm.name} /></label>
        <label>Harga<input type="number" bind:value={prodForm.price} /></label>
        <label>Stok<input type="number" bind:value={prodForm.stock} /></label>
        <label>Kategori
          <select bind:value={prodForm.categoryId}>
            <option value="">-</option>
            {#each categories as c}<option value={c.id}>{c.name}</option>{/each}
          </select>
        </label>
        <label>Deskripsi<input bind:value={prodForm.description} style="min-width:220px" /></label>
        <button on:click={saveProduct}>{prodForm.id ? 'Update' : 'Tambah'}</button>
        {#if prodForm.id}<button class="secondary" on:click={() => prodForm = {id:null,name:'',price:'',stock:'',categoryId:'',description:''}}>Batal</button>{/if}
      </div>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>ID</th><th>Nama</th><th>Harga</th><th>Stok</th><th>Kategori</th><th>Deskripsi</th><th>Aksi</th></tr></thead>
        <tbody>
          {#each products as p}
            <tr>
              <td>{p.id}</td><td>{p.name}</td><td>{fmtMoney(p.price)}</td><td>{p.stock}</td><td>{p.category_id || '-'}</td><td>{p.description || '-'}</td>
              <td><button class="secondary" on:click={() => editRow('prod', p)}>Edit</button> <button class="danger" on:click={() => deleteProduct(p.id)}>Hapus</button></td>
            </tr>
          {/each}
          {#if products.length === 0}<tr><td colspan="7" class="muted">Belum ada data.</td></tr>{/if}
        </tbody>
      </table>
    </div>
  {/if}

  {#if tab === 'orders' && token}
    <div class="card">
      <h3>Orders (order-service :3004)</h3>
      <p class="muted">Order memvalidasi user & produk ke service terkait lewat HTTP.</p>
      <div class="row">
        <label>User
          <select bind:value={orderForm.userId} disabled={!!orderForm.id}>
            <option value="">Pilih user</option>
            {#each users as u}<option value={u.id}>{u.id} - {u.name}</option>{/each}
          </select>
        </label>
        <label>Produk
          <select bind:value={orderForm.productId} disabled={!!orderForm.id}>
            <option value="">Pilih produk</option>
            {#each products as p}<option value={p.id}>{p.id} - {p.name} ({fmtMoney(p.price)})</option>{/each}
          </select>
        </label>
        <label>Qty<input type="number" min="1" bind:value={orderForm.quantity} /></label>
        {#if orderForm.id}
          <label>Status
            <select bind:value={orderForm.status}>
              <option value="pending">pending</option>
              <option value="paid">paid</option>
              <option value="shipped">shipped</option>
              <option value="done">done</option>
              <option value="cancelled">cancelled</option>
            </select>
          </label>
        {/if}
        <button on:click={saveOrder}>{orderForm.id ? 'Update' : 'Buat Order'}</button>
        {#if orderForm.id}<button class="secondary" on:click={() => orderForm = {id:null,userId:'',productId:'',quantity:1,status:'pending'}}>Batal</button>{/if}
      </div>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>ID</th><th>User ID</th><th>Product ID</th><th>Qty</th><th>Total</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>
          {#each orders as o}
            <tr>
              <td>{o.id}</td><td>{o.user_id}</td><td>{o.product_id}</td><td>{o.quantity}</td><td>{fmtMoney(o.total)}</td><td>{o.status}</td>
              <td><button class="secondary" on:click={() => editRow('order', o)}>Edit</button> <button class="danger" on:click={() => deleteOrder(o.id)}>Hapus</button></td>
            </tr>
          {/each}
          {#if orders.length === 0}<tr><td colspan="7" class="muted">Belum ada data.</td></tr>{/if}
        </tbody>
      </table>
    </div>
  {/if}
</main>
