const cfg=window.RINDIK_SUPABASE;
if(!cfg?.url||!cfg?.publishableKey) throw new Error('Konfigurasi Supabase belum tersedia.');
const db=window.supabase.createClient(cfg.url,cfg.publishableKey);

const data={
  orders:[],attendance:[],targets:[],customers:[],products:[],production:[],agenda:[],
  artisans:[],artisanRates:[],invoices:[],exportShipments:[],expenses:[],payments:[],employees:[],payroll:[],companySettings:null,aiTasks:[],aiTeam:[]
};
let currentUserId=null;
let mode='login',activeForm='',editingId=null,starting=false,appStarting=false;data.role='Owner/Admin';

const el=id=>document.getElementById(id);
const msg=(id,v)=>{const x=el(id);if(x)x.textContent=v||''};
const money=v=>'Rp '+new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(Number(v||0));
const date=v=>v?new Date(v+'T00:00:00').toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}):'—';
const time=v=>v?new Date(v).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
const noUpdatedAt=new Set(['attendance','expenses','payments','orders']);

const forms={
  customer:{table:'customers',title:'Customer / Buyer',eyebrow:'CRM',fields:[
    ['customer_code','Kode customer','text'],['name','Nama','text',1],['company_name','Perusahaan','text'],
    ['country','Negara','text'],['city','Kota','text'],['phone','WhatsApp / Telepon','text'],
    ['email','Email','email'],['customer_type','Tipe','select',0,['Retail','Wholesale','B2B','Export']],
    ['status','Status','select',0,['Prospek','Aktif','Tidak Aktif']],['notes','Catatan','text']
  ]},
  product:{table:'products',title:'Produk & Stok',eyebrow:'INVENTORY',fields:[
    ['sku','SKU','text',1],['name','Nama produk','text',1],['category','Kategori','text'],
    ['material','Material','text'],['unit','Satuan','text'],['cost_price','Harga modal','number'],
    ['selling_price','Harga jual','number'],['image_url','URL foto produk','url'],['stock','Stok awal','number'],['min_stock','Minimum stok','number'],
    ['active','Status produk','select',0,['Ya','Tidak']],['notes','Catatan','text']
  ]},
  order:{table:'orders',title:'Pesanan / PO',eyebrow:'PENJUALAN',fields:[
    ['order_code','Kode PO / Pesanan','text'],['order_date','Tanggal order','date'],['due_date','Target kirim','date',1],['customer_id','Customer / Buyer','customer',1],
    ['sku','Produk / SKU','product',1],['quantity','Qty','number',1],['unit_price','Harga / pcs','number',1],
    ['total_amount','Total','number',1],['dp_amount','DP','number'],['status','Status','select',0,['Baru','Menunggu Pembayaran','Diproduksi','Siap Kirim','Selesai','Batal']],
    ['payment_status','Pembayaran','select',0,['Belum Lunas','DP','Lunas']],['currency','Mata uang','select',0,['IDR','USD']],
    ['notes','Catatan','text']
  ]},
  production:{table:'production_orders',title:'Produksi & Pembelian dari Pengrajin',eyebrow:'PRODUKSI · HARGA BELI PENGRAJIN',fields:[
    ['production_code','Kode produksi','text',1],['order_id','Pesanan / PO','order'],['product_id','Produk','product_id'],
    ['artisan_id','Pengrajin (penganyam)','artisan_id'],['qty_planned','Qty rencana','number',1],['qty_completed','Qty selesai','number'],
    ['purchase_price','Harga beli pengrajin / pcs','number',1],['purchase_total','Total nilai beli pengrajin','number'],['artisan_payment_status','Pembayaran pengrajin','select',0,['Belum Dibayar','Sebagian','Dibayar']],
    ['start_date','Mulai','date'],['due_date','Jatuh tempo','date'],['status','Status','select',0,['Rencana','Diproses','QC','Selesai','Batal']],['notes','Catatan','text']
  ]},
  artisan:{table:'artisans',title:'Pengrajin Anyaman',eyebrow:'PENGRAJIN · BORONGAN PRODUK',fields:[
    ['artisan_code','Kode pengrajin','text'],['name','Nama pengrajin','text',1],['division','Bagian','text'],['phone','Telepon','text'],
    ['address','Alamat','text'],['skill','Keahlian anyaman','text'],['work_type','Sistem kerja','select',0,['Borongan Produk','Per Produk']],['status','Status','select',0,['Aktif','Nonaktif']],
    ['joined_date','Bergabung','date'],['daily_capacity','Kapasitas / hari (pcs)','number'],['notes','Catatan','text']
  ]},
  attendance:{table:'attendance',title:'Absensi Karyawan Toko',eyebrow:'KARYAWAN · GAJI HARIAN',fields:[
    ['employee_id','Karyawan toko','employee',1],['attendance_date','Tanggal','date',1],['check_in','Jam masuk','datetime-local'],['check_out','Jam pulang','datetime-local'],['status','Status','select',1,['Hadir','Terlambat','Izin','Sakit']],['notes','Catatan','text']
  ]},
  invoice:{table:'invoices',title:'Invoice',eyebrow:'TAGIHAN',fields:[
    ['invoice_no','Nomor invoice','text',1],['order_id','Pesanan / PO','order'],
    ['customer_id','Customer / Buyer','customer'],['issue_date','Tanggal','date',1],['due_date','Jatuh tempo','date'],
    ['subtotal','Subtotal','number'],['shipping_cost','Ongkir','number'],['discount','Diskon','number'],
    ['total','Total','number',1],['paid_amount','Sudah dibayar','number'],
    ['status','Status','select',0,['Draft','Terkirim','Sebagian','Lunas','Batal']],['notes','Catatan','text']
  ]},
  export:{table:'export_shipments',title:'Export Shipment & FOB',eyebrow:'EXPORT',fields:[
    ['shipment_code','Kode shipment','text',1],['customer_id','Customer / Buyer','customer'],
    ['country','Negara tujuan','text'],['destination','Pelabuhan / kota','text'],['shipment_date','Tanggal kirim','date'],
    ['incoterm','Incoterm','select',0,['FOB','EXW','CIF']],['cbm','CBM','number'],['carton_count','Jumlah karton','number'],
    ['piece_count','Jumlah pcs','number'],['fob_total','Total FOB','number'],['currency','Mata uang','select',0,['USD','IDR']],
    ['status','Status','select',0,['Rencana','Booking','Dokumen','Dikirim','Selesai']],['notes','Catatan','text']
  ]},
  payment:{table:'payments',title:'Pembayaran Customer',eyebrow:'PEMBAYARAN',fields:[
    ['invoice_id','Invoice','invoice'],['order_id','Pesanan / PO','order'],['payment_date','Tanggal','date',1],
    ['amount','Jumlah pembayaran','number',1],['payment_method','Metode','select',0,['Cash','Transfer','Bank','Lainnya']],
    ['reference_no','No. referensi','text'],['notes','Catatan','text']
  ]},
  expense:{table:'expenses',title:'Pengeluaran',eyebrow:'KEUANGAN',fields:[
    ['expense_date','Tanggal','date',1],['category','Kategori','text',1],['description','Keterangan','text',1],
    ['amount','Jumlah','number',1],['payment_method','Metode','select',0,['Cash','Transfer','Bank','Lainnya']],['notes','Catatan','text']
  ]},
  agenda:{table:'agenda_events',title:'Agenda & Kalender',eyebrow:'AGENDA',fields:[['title','Judul agenda','text',1],['agenda_date','Tanggal','date',1],['start_time','Jam mulai','time'],['end_time','Jam selesai','time'],['category','Kategori','select',0,['Agenda','Follow-up Customer','Produksi','Pengiriman','Meeting','Pembayaran','Pribadi','Lainnya']],['reminder_minutes','Ingatkan (menit sebelum)','number'],['status','Status','select',0,['Terjadwal','Selesai','Batal']],['notes','Catatan','text']]},
  employee:{table:'employees',title:'Karyawan Toko',eyebrow:'KARYAWAN · GAJI HARIAN',fields:[['employee_code','Kode karyawan','text'],['name','Nama','text',1],['employment_type','Jenis tenaga kerja','select',0,['Karyawan Toko','Admin','Sales','Gudang','Lainnya']],['division','Divisi','text'],['position','Jabatan','text'],['phone','Telepon','text'],['address','Alamat','text'],['join_date','Tanggal bergabung','date'],['salary_type','Tipe gaji','select',0,['Harian','Bulanan','Borongan']],['base_salary','Upah dasar / hari atau bulan','number'],['overtime_rate','Tarif lembur / jam','number'],['status','Status','select',0,['Aktif','Nonaktif']],['notes','Catatan','text']]},
  payrollForm:{table:'payroll',title:'Payroll',eyebrow:'PENGGAJIAN',fields:[['employee_id','Karyawan','employee',1],['payroll_month','Bulan payroll','date',1],['base_salary','Gaji pokok','number',1],['overtime_hours','Jam lembur','number'],['overtime_amount','Nilai lembur','number'],['allowance','Tunjangan','number'],['deduction','Potongan','number'],['net_salary','Gaji netto','number',1],['payment_date','Tanggal bayar','date'],['payment_status','Status pembayaran','select',0,['Belum Dibayar','Dibayar']],['notes','Catatan','text']]},
  target:{table:'business_targets',title:'Target Bisnis',eyebrow:'TARGET',fields:[
    ['title','Nama target','text',1],['target_value','Nilai target','number',1],['current_value','Realisasi','number'],
    ['unit','Satuan','select',0,['Rp','pcs','%','order']],['period_label','Periode','text']
  ]}
};

function setView(v){
  const x=el(v);if(!x)return;
  document.querySelectorAll('.view').forEach(a=>a.classList.remove('active'));
  x.classList.add('active');
  document.querySelectorAll('[data-view]').forEach(a=>a.classList.toggle('active',a.dataset.view===v));
  history.replaceState(null,'','#'+v);
  document.querySelector('aside')?.classList.remove('open');
}
document.querySelectorAll('[data-view]').forEach(a=>a.onclick=e=>{e.preventDefault();setView(a.dataset.view)});
el('menu').onclick=()=>document.querySelector('aside').classList.toggle('open');

const action=(table,id,extra='')=>'<td class="actions"><button type="button" class="row-btn" data-action="edit" data-table="'+table+'" data-id="'+id+'">Edit</button>'+extra+'<button type="button" class="row-btn danger" data-action="delete" data-table="'+table+'" data-id="'+id+'">Hapus</button></td>';
function addActions(){
  document.querySelectorAll('table thead tr').forEach(tr=>{
    if(!tr.querySelector('.actions-head')) tr.insertAdjacentHTML('beforeend','<th class="actions-head">AKSI</th>');
  });
}

function relationOptions(type,value,name,required=false){
  const req=required?' required':'';
  const key='rel-'+String(name||type).replace(/[^a-zA-Z0-9_-]/g,'');
  let items=[],placeholder='Cari...';
  if(type==='customer'){
    placeholder='🔎 Cari nama buyer / perusahaan / kode';
    items=data.customers.map(x=>({id:x.id,label:x.name+(x.company_name?' · '+x.company_name:''),code:x.customer_code||''}));
  }else if(type==='artisan_id'){
    placeholder='🔎 Cari nama pengrajin / kode';
    items=data.artisans.filter(x=>x.status!=='Nonaktif'||String(x.id)===String(value)).map(x=>({id:x.id,label:x.name,code:x.artisan_code||''}));
  }else if(type==='employee'){
    placeholder='🔎 Cari nama karyawan / jabatan';
    items=data.employees.filter(x=>x.status!=='Nonaktif'||String(x.id)===String(value)).map(x=>({id:x.id,label:x.name,code:x.employee_code||''}));
  }else if(type==='product_id'){
    placeholder='🔎 Cari SKU / nama produk';
    items=data.products.filter(x=>x.active!==false||String(x.id)===String(value)).map(x=>({id:x.id,label:x.sku+' · '+x.name,code:x.sku||''}));
  }else if(type==='product'){
    placeholder='🔎 Cari SKU / nama produk';
    items=data.products.filter(x=>x.active!==false||String(x.sku)===String(value)).map(x=>({id:x.sku,label:x.sku+' · '+x.name,code:x.sku||''}));
  }else if(type==='order'){
    placeholder='🔎 Cari nomor PO / buyer';
    items=data.orders.map(x=>({id:x.id,label:(x.order_code||x.id)+' · '+(x.customer_name||''),code:x.order_code||''}));
  }else if(type==='invoice'){
    placeholder='🔎 Cari nomor invoice';
    items=data.invoices.map(x=>({id:x.id,label:x.invoice_no+' · '+money(x.total),code:x.invoice_no||''}));
  }
  const selected=items.find(x=>String(x.id)===String(value));
  const selectedText=selected?(selected.label+(selected.code&&selected.label.indexOf(selected.code)<0?' · '+selected.code:'')):'';
  const listId=key+'-list';
  const opts=items.map(x=>'<option data-id="'+esc(x.id)+'" value="'+esc(x.label+(x.code&&x.label.indexOf(x.code)<0?' · '+x.code:''))+'"></option>').join('');
  return '<div class="relation-search-wrap"><input class="relation-search" type="text" list="'+listId+'" placeholder="'+placeholder+'" value="'+esc(selectedText)+'" autocomplete="off" data-relation-type="'+esc(type)+'" data-relation-name="'+esc(name||'')+'"'+(required?' required':'')+'><datalist id="'+listId+'">'+opts+'</datalist><input type="hidden" name="'+esc(name||'')+'" value="'+esc(value||'')+'"'+(required?'':'')+'></div>';
}
function fieldHtml(field,row){
  const [name,label,type,required,choices]=field;
  let value=row?.[name];
  if(value===undefined||value===null||value===''){
    if(['quantity','qty_planned'].includes(name)) value=1;
    else if(['issue_date','expense_date','start_date','joined_date','shipment_date','payment_date'].includes(name)) value=today();
    else value='';
  }
  const req=required?' required':'';
  if(name==='active'&&type==='select'&&Array.isArray(choices)) value=value===true?'Ya':value===false?'Tidak':value;
  if(type==='datetime-local'&&value){const d=new Date(value);if(!Number.isNaN(d.getTime()))value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
  if(name==='image_url'){
    const current=value?'<img class="product-photo-preview" src="'+esc(value)+'" alt="Foto produk" onerror="this.style.display=\'none\'">':'';
    return '<label>Foto produk <input name="image_file" type="file" accept="image/*" capture="environment"><small>Pilih foto produk dari Google Photos atau galeri HP/laptop melalui pemilih file. Setelah dipilih dan formulir disimpan, foto diunggah ke penyimpanan Rindik Art dan dapat dilihat dari semua perangkat. Gunakan foto asli produk.</small><div class="product-photo-upload-preview">'+current+'</div><input name="image_url" type="hidden" value="'+esc(value)+'"></label>';
  }
  if(['customer','product','order','invoice','product_id','artisan_id'].includes(type)){
    let html=relationOptions(type,value,name,!!required);
    if(activeForm==='order'&&(type==='customer'||type==='product')){
      const addLabel=type==='customer'?'＋ Customer baru':'＋ Produk baru';
      html='<div class="relation-add-wrap">'+html+'<button type="button" class="secondary relation-add-btn" data-quick-add="'+type+'">'+addLabel+'</button></div>';
      if(type==='customer') html+='<small class="field-help">Ketik nama buyer untuk mencari cepat. Jika belum ada, klik “Customer baru”.</small>';
      if(type==='product') html+='<small class="field-help">Ketik SKU atau nama produk untuk mencari cepat.</small>';
    }
    return '<label>'+label+html+'</label>';
  }
  if(type==='select') return '<label>'+label+'<select name="'+name+'"'+req+'>'+choices.map(o=>'<option value="'+esc(o)+'" '+(String(value)===String(o)?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select></label>';
  const readonly=['total_amount','purchase_total'].includes(name)?' readonly':'';
  return '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'"'+req+readonly+'></label>';
}

function orderDraftFromForm(){
  const form=el('dataForm');if(!form)return {};
  const raw=Object.fromEntries(new FormData(form));
  Object.keys(raw).forEach(k=>{if(raw[k]==='')delete raw[k]});
  return raw;
}

async function quickAddOrderMaster(type){
  const draft=orderDraftFromForm();
  if(type==='customer'){
    const name=window.prompt('Nama customer / buyer baru:','');if(name===null||!name.trim())return;
    const company=window.prompt('Nama perusahaan (boleh kosong):','')||'';
    const country=window.prompt('Negara / lokasi:','Indonesia')||'Indonesia';
    const phone=window.prompt('WhatsApp / Telepon (boleh kosong):','')||'';
    const code='CUS-'+String(data.customers.length+1).padStart(3,'0');
    msg('formMessage','Menyimpan customer baru...');
    const {data:created,error}=await db.from('customers').insert({customer_code:code,name:name.trim(),company_name:company.trim(),country:country.trim(),phone:phone.trim(),customer_type:country.trim().toLowerCase()==='indonesia'?'Wholesale':'Export',status:'Aktif'}).select().single();
    if(error){msg('formMessage','Gagal menyimpan customer: '+error.message);return}
    await load();
    draft.customer_id=created.id;
    draft.customer_code=created.customer_code;
    openForm('order',draft);
    msg('formMessage','✓ Customer baru tersimpan dan sudah dipilih untuk PO.');
    return;
  }
  if(type==='product'){
    const sku=window.prompt('SKU produk baru:','');if(sku===null||!sku.trim())return;
    const name=window.prompt('Nama produk baru:',sku.trim())||sku.trim();
    const priceRaw=window.prompt('Harga jual / pcs (angka saja):','0');if(priceRaw===null)return;
    const price=Number(priceRaw||0);
    const stockRaw=window.prompt('Stok awal:','0');if(stockRaw===null)return;
    const stock=Number(stockRaw||0);
    const code=sku.trim();
    msg('formMessage','Menyimpan produk baru...');
    const {data:created,error}=await db.from('products').insert({sku:code,name:name.trim(),selling_price:price,cost_price:0,stock,min_stock:0,active:true}).select().single();
    if(error){msg('formMessage','Gagal menyimpan produk: '+error.message);return}
    await load();
    draft.sku=created.sku;
    draft.unit_price=created.selling_price||0;
    openForm('order',draft);
    msg('formMessage','✓ Produk baru tersimpan dan sudah dipilih untuk PO.');
  }
}

document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!el('modal').hidden){el('cancelModal')?.click()}});
document.addEventListener('click',e=>{
  const filter=e.target.closest('[data-ai-filter]');
  if(filter){aiApprovalFilter=filter.dataset.aiFilter;renderAiApprovals();return;}
  const decision=e.target.closest('[data-ai-decision]');
  if(decision){handleAiDecision(decision.dataset.id,decision.dataset.aiDecision);return;}
  const refresh=e.target.closest('[data-ai-refresh]');
  if(refresh){load().then(()=>setView('ai-approvals'));return;}
  const b=e.target.closest('[data-quick-add]');
  if(!b)return;
  quickAddOrderMaster(b.dataset.quickAdd);
});

function openForm(type,row=null){
  const f=forms[type];if(!f)return;
  activeForm=type;editingId=row?.id||null;
  el('formEyebrow').textContent=f.eyebrow;
  el('formTitle').textContent=editingId?'Edit Data · '+f.title:'Tambah '+f.title;
  msg('formMessage','');
  const fields=el('formFields');
  if(!fields){console.error('formFields tidak ditemukan');return}
  if(type==='order'&&!editingId){
    const code='PO-'+today().replaceAll('-','')+'-'+String(data.orders.length+1).padStart(3,'0');
    fields.innerHTML='<label>Kode PO<input name="order_code" value="'+code+'" required></label><label>Tanggal order<input name="order_date" type="date" value="'+today()+'" required></label><label>Target kirim<input name="due_date" type="date" required></label><label>Customer / Buyer'+relationOptions('customer',row?.customer_id,'customer_id',true)+'<button type="button" class="secondary relation-add-btn" data-quick-add="customer">＋ Customer baru</button></label><div class="multi-order-box"><div class="multi-order-title"><div><b>Daftar Produk / Varian</b><small>Tambahkan semua varian dalam satu PO.</small></div><button type="button" class="secondary" id="addMultiOrderLine">＋ Tambah Produk</button></div><div class="multi-order-head"><span>Produk / Varian</span><span>Qty</span><span>Harga / pcs</span><span>Total</span><span></span></div><div id="multiOrderLines"></div><input type="hidden" id="multiOrderLinesJson" name="lines_json"></div><div class="multi-order-summary"><label>DP / Uang muka<input id="multiOrderDp" name="dp_amount" type="number" min="0" value="0"></label><div><small>Total seluruh produk</small><b id="multiOrderGrand">Rp 0</b><small id="multiOrderQty">0 pcs</small><small>Sisa setelah DP: <strong id="multiOrderBalance">Rp 0</strong></small></div></div><label>Status<select name="status"><option>Baru</option><option>Menunggu Pembayaran</option><option>Diproduksi</option><option>Siap Kirim</option><option>Selesai</option><option>Batal</option></select></label><label>Pembayaran<select name="payment_status"><option>Belum Lunas</option><option>DP</option><option>Lunas</option></select></label><label>Mata uang<select name="currency"><option>IDR</option><option>USD</option></select></label><label>Catatan<textarea name="notes" rows="2"></textarea></label>';
  }else fields.innerHTML=f.fields.map(x=>fieldHtml(x,row)).join('');
  fields.style.display='grid';
  fields.style.gap='2px';
  if(type==='order'&&!editingId)bindMultiOrderBuilder();
  if(type==='customer'&&!editingId&&!row?.customer_code){
    const n=String(data.customers.length+1).padStart(3,'0');
    fields.querySelector('[name="customer_code"]').value='CUS-'+n;
  }
  if(type==='product'&&!editingId) {
    const sku=fields.querySelector('[name="sku"]'); if(sku) sku.focus();
  }
  if(type==='order'&&!editingId&&!row?.order_code){
    const d=today().replaceAll('-','');const code='PO-'+d+'-'+String(data.orders.length+1).padStart(3,'0');
    fields.querySelector('[name="order_code"]').value=code;
  }
  if(type==='production'){
    const prodSel=fields.querySelector('[name="product_id"]'), artisanSel=fields.querySelector('[name="artisan_id"]'), price=fields.querySelector('[name="purchase_price"]'), total=fields.querySelector('[name="purchase_total"]'), qty=fields.querySelector('[name="qty_planned"]');
    const fillRate=()=>{
      const rate=data.artisanRates.find(x=>String(x.artisan_id)===String(artisanSel?.value)&&String(x.product_id)===String(prodSel?.value)&&x.active!==false);
      if(rate&&price)price.value=Number(rate.purchase_price||0);
      if(total)total.value=Number(qty?.value||0)*Number(price?.value||0);
    };
    prodSel?.addEventListener('change',fillRate);artisanSel?.addEventListener('change',fillRate);qty?.addEventListener('input',()=>{if(total)total.value=Number(qty.value||0)*Number(price?.value||0)});price?.addEventListener('input',()=>{if(total)total.value=Number(qty?.value||0)*Number(price.value||0)});
    fillRate();
  }
  if(type==='payrollForm'){
    const empSel=fields.querySelector('[name="employee_id"]'), month=fields.querySelector('[name="payroll_month"]'), base=fields.querySelector('[name="base_salary"]');
    const calcDaily=()=>{
      const emp=data.employees.find(x=>String(x.id)===String(empSel?.value));
      if(!emp||!base)return;
      if(emp.salary_type==='Harian'){
        const ym=String(month?.value||today()).slice(0,7);
        const days=data.attendance.filter(a=>String(a.employee_id)===String(emp.id)&&String(a.attendance_date||'').startsWith(ym)&&['Hadir','Terlambat'].includes(a.status)).length;
        base.value=days*Number(emp.base_salary||0);
      }else if(!editingId){base.value=Number(emp.base_salary||0);}
    };
    empSel?.addEventListener('change',calcDaily);month?.addEventListener('change',calcDaily);calcDaily();
  }
  if(type==='invoice'){
    const sub=fields.querySelector('[name="subtotal"]'),ship=fields.querySelector('[name="shipping_cost"]'),disc=fields.querySelector('[name="discount"]'),tot=fields.querySelector('[name="total"]');
    const calc=()=>{if(tot)tot.value=Math.max(0,Number(sub?.value||0)+Number(ship?.value||0)-Number(disc?.value||0));};
    sub?.addEventListener('input',calc);ship?.addEventListener('input',calc);disc?.addEventListener('input',calc);calc();
  }
  if(type==='order'){
    const ps=fields.querySelector('[name="sku"]'),q=fields.querySelector('[name="quantity"]'),u=fields.querySelector('[name="unit_price"]'),tot=fields.querySelector('[name="total_amount"]');
    const calc=()=>{const p=data.products.find(x=>String(x.sku)===String(ps?.value));if(p&&!u.value)u.value=Number(p.selling_price||0);if(tot)tot.value=Number(q?.value||0)*Number(u?.value||0)};
    ps?.addEventListener('change',()=>{const p=data.products.find(x=>String(x.sku)===String(ps.value));if(p)u.value=Number(p.selling_price||0);calc()});
    q?.addEventListener('input',calc);u?.addEventListener('input',calc);calc();
  }
  el('modal').hidden=false;
}


function groupOrders(rows){
  const map=new Map();
  rows.forEach(x=>{
    const key=String(x.order_code||x.id);
    if(!map.has(key))map.set(key,{...x,items:[],total_amount:0,quantity:0,dp_amount:0});
    const g=map.get(key);g.items.push(x);g.total_amount+=Number(x.total_amount||0);g.quantity+=Number(x.quantity||0);g.dp_amount+=Number(x.dp_amount||0);
  });
  return [...map.values()].sort((a,b)=>String(b.order_date||'').localeCompare(String(a.order_date||'')));
}
function multiOrderLineHtml(){
  const opts=data.products.filter(p=>p.active!==false).map(p=>'<option value="'+esc(p.sku)+'">'+esc(p.sku+' · '+p.name)+'</option>').join('');
  return '<div class="multi-order-line"><select data-line-sku required><option value="">Pilih produk / varian</option>'+opts+'</select><input data-line-qty type="number" min="1" value="1" required placeholder="Qty"><input data-line-price type="number" min="0" value="0" required placeholder="Harga / pcs"><b data-line-total>Rp 0</b><button type="button" class="row-btn danger" data-remove-line>×</button></div>';
}
function refreshMultiOrderTotals(){
  const rows=[...document.querySelectorAll('#multiOrderLines .multi-order-line')];let sum=0,qty=0;
  rows.forEach(row=>{
    const sku=row.querySelector('[data-line-sku]').value,p=data.products.find(x=>String(x.sku)===String(sku));
    const q=Math.max(0,Number(row.querySelector('[data-line-qty]').value||0));
    const price=Math.max(0,Number(row.querySelector('[data-line-price]').value||0));
    const line=q*price;sum+=line;qty+=q;row.querySelector('[data-line-total]').textContent=money(line);
    if(p&&!row.querySelector('[data-line-price]').dataset.touched)row.querySelector('[data-line-price]').value=Number(p.selling_price||0);
  });
  const dp=Number(el('multiOrderDp')?.value||0);
  if(el('multiOrderGrand'))el('multiOrderGrand').textContent=money(sum);
  if(el('multiOrderQty'))el('multiOrderQty').textContent=qty+' pcs';
  if(el('multiOrderBalance'))el('multiOrderBalance').textContent=money(Math.max(0,sum-dp));
  if(el('multiOrderLinesJson'))el('multiOrderLinesJson').value=JSON.stringify(rows.map(row=>({sku:row.querySelector('[data-line-sku]').value,quantity:Number(row.querySelector('[data-line-qty]').value||0),unit_price:Number(row.querySelector('[data-line-price]').value||0)})).filter(x=>x.sku&&x.quantity>0));
}
function bindMultiOrderBuilder(){
  const add=()=>{
    el('multiOrderLines').insertAdjacentHTML('beforeend',multiOrderLineHtml());
    const row=el('multiOrderLines').lastElementChild;
    row.querySelector('[data-line-sku]').addEventListener('change',()=>{
      const p=data.products.find(x=>String(x.sku)===String(row.querySelector('[data-line-sku]').value));
      if(p){row.querySelector('[data-line-price]').value=Number(p.selling_price||0);row.querySelector('[data-line-price]').dataset.touched='';}
      refreshMultiOrderTotals();
    });
    row.querySelectorAll('input').forEach(x=>x.addEventListener('input',()=>{if(x.matches('[data-line-price]'))x.dataset.touched='1';refreshMultiOrderTotals()}));
    refreshMultiOrderTotals();
  };
  el('addMultiOrderLine')?.addEventListener('click',add);
  el('multiOrderLines')?.addEventListener('click',e=>{if(e.target.closest('[data-remove-line]')){if(el('multiOrderLines').children.length>1)e.target.closest('.multi-order-line').remove();refreshMultiOrderTotals()}});
  el('multiOrderDp')?.addEventListener('input',refreshMultiOrderTotals);
  add();
}
async function createInvoiceForOrderGroup(orderCode){
  const rows=data.orders.filter(x=>String(x.order_code)===String(orderCode));if(!rows.length)return;
  if(data.invoices.some(i=>String(i.order_id)===String(rows[0].id))){alert('Invoice untuk PO ini sudah ada.');return;}
  const subtotal=rows.reduce((n,x)=>n+Number(x.total_amount||0),0),dp=rows.reduce((n,x)=>n+Number(x.dp_amount||0),0);
  const no='INV-'+today().replaceAll('-','')+'-'+String(data.invoices.length+1).padStart(3,'0');
  const result=await db.from('invoices').insert({invoice_no:no,order_id:rows[0].id,customer_id:rows[0].customer_id,issue_date:today(),subtotal,shipping_cost:0,discount:0,total:subtotal,paid_amount:dp,status:dp>=subtotal?'Lunas':dp>0?'Sebagian':'Terkirim',notes:'Invoice gabungan untuk PO '+orderCode});
  if(result.error){alert('Invoice gagal dibuat: '+result.error.message);return;}
  await load();const inv=data.invoices.find(x=>x.invoice_no===no);if(inv)openInvoicePreview(inv.id);
}


let aiApprovalFilter='pending';
function renderAiApprovals(){
  const pending=data.aiTasks.filter(t=>t.status==='awaiting_approval');
  const approved=data.aiTasks.filter(t=>t.status==='completed'&&t.approved_at);
  const rejected=data.aiTasks.filter(t=>t.status==='cancelled'&&String(t.error_message||'').startsWith('Ditolak pemilik:'));
  const all=data.aiTasks.filter(t=>t.status==='awaiting_approval'||(t.status==='completed'&&t.approved_at)||(t.status==='cancelled'&&String(t.error_message||'').startsWith('Ditolak pemilik:')));
  const count=el('aiPendingCount');if(count)count.textContent=pending.length;
  const totals=el('aiApprovalSummary');
  if(totals)totals.innerHTML='<article><span>Menunggu persetujuan</span><b>'+pending.length+'</b></article><article><span>Disetujui</span><b>'+approved.length+'</b></article><article><span>Ditolak</span><b>'+rejected.length+'</b></article>';
  document.querySelectorAll('[data-ai-filter]').forEach(b=>b.classList.toggle('active',b.dataset.aiFilter===aiApprovalFilter));
  const host=el('aiApprovalRows');if(!host)return;
  const visible=aiApprovalFilter==='pending'?pending:aiApprovalFilter==='approved'?approved:aiApprovalFilter==='rejected'?rejected:all;
  if(!visible.length){
    const labels={pending:'Tidak ada permintaan yang menunggu persetujuan.',approved:'Belum ada permintaan yang disetujui.',rejected:'Belum ada permintaan yang ditolak.',all:'Belum ada riwayat permintaan AI.'};
    host.innerHTML='<div class="ai-empty">'+labels[aiApprovalFilter]+'</div>';return;
  }
  host.innerHTML=visible.slice().sort((x,y)=>new Date(y.updated_at||y.created_at||0)-new Date(x.updated_at||x.created_at||0)).map(t=>{
    const agent=data.aiTeam?.find(a=>a.agent_key===t.assigned_agent);
    const out=t.output_payload||{},findings=Array.isArray(out.findings)?out.findings:[],recs=Array.isArray(out.recommendations)?out.recommendations:[];
    const dateText=t.created_at?new Date(t.created_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):'—';
    const isPending=t.status==='awaiting_approval',isApproved=t.status==='completed'&&!!t.approved_at;
    const statusLabel=isPending?'MENUNGGU PERSETUJUAN':isApproved?'DISETUJUI':'DITOLAK';
    const decisionText=isApproved&&t.approved_at?'Disetujui: '+new Date(t.approved_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):!isPending&&t.updated_at?'Diputuskan: '+new Date(t.updated_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}):'Diajukan: '+dateText;
    const reason=!isPending&&!isApproved?String(t.error_message||'').replace(/^Ditolak pemilik:\\s*/,''):'';
    return '<article class="ai-request-card"><div class="ai-request-head"><div><span class="ai-agent">'+esc(agent?.name||t.assigned_agent||'AI')+'</span><span class="ai-task-type">'+esc(t.task_type||'Permintaan AI')+'</span></div><small>'+esc(dateText)+'</small></div><h3>'+esc(t.title||'Permintaan AI')+'</h3><p class="ai-summary">'+esc(out.summary||'Belum ada ringkasan hasil AI.')+'</p>'+
      (findings.length?'<div class="ai-detail"><b>Temuan</b><ul>'+findings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'')+
      (recs.length?'<div class="ai-detail"><b>Rekomendasi</b><ul>'+recs.map(x=>'<li><strong>'+esc(x.priority||'')+'</strong> · '+esc(x.action||'')+(x.reason?' — '+esc(x.reason):'')+'</li>').join('')+'</ul></div>':'')+
      (out.draft?'<div class="ai-draft"><b>Draft</b><p>'+esc(out.draft)+'</p></div>':'')+
      (Array.isArray(out.data_gaps)&&out.data_gaps.length?'<div class="ai-detail"><b>Data yang belum tersedia</b><ul>'+out.data_gaps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'')+
      '<div class="ai-history-status"><b>'+statusLabel+'</b><small>'+esc(decisionText)+'</small>'+(reason?'<p>Alasan penolakan: '+esc(reason)+'</p>':'')+'</div>'+
      (isPending?'<div class="ai-request-actions"><button type="button" class="primary" data-ai-decision="approve" data-id="'+esc(t.id)+'">Setujui</button><button type="button" class="secondary ai-reject" data-ai-decision="reject" data-id="'+esc(t.id)+'">Tolak</button></div>':'')+'</article>';
  }).join('');
}
async function handleAiDecision(id,decision){
  const task=data.aiTasks.find(t=>String(t.id)===String(id));
  if(!task||task.status!=='awaiting_approval')return;
  let patch={updated_at:new Date().toISOString(),approved_by:currentUserId};
  if(decision==='approve'){
    if(!confirm('Setujui hasil analisis dari '+(task.assigned_agent||'AI')+'?'))return;
    patch.status='completed';patch.approved_at=new Date().toISOString();patch.error_message=null;
  }else{
    const reason=window.prompt('Alasan penolakan (wajib diisi):','');
    if(reason===null)return;
    if(!reason.trim()){alert('Alasan penolakan wajib diisi.');return;}
    patch.status='cancelled';patch.error_message='Ditolak pemilik: '+reason.trim();patch.approved_at=null;
  }
  const {error}=await db.from('ai_tasks').update(patch).eq('id',id).eq('status','awaiting_approval');
  if(error){alert('Keputusan belum tersimpan: '+error.message);return;}
  await load();setView('ai-approvals');
  alert(decision==='approve'?'Persetujuan berhasil dicatat.':'Permintaan berhasil ditolak.');
}

function render(){
  const o=data.orders;
  el('salesTotal').textContent=money(o.reduce((n,x)=>n+Number(x.total_amount||0),0));
  el('ordersTotal').textContent=groupOrders(o).length;
  el('attendanceTotal').textContent=data.attendance.filter(x=>x.attendance_date===today()&&['Hadir','Terlambat'].includes(x.status)).length;
  el('targetsTotal').textContent=data.targets.length;
  el('productsTotal').textContent=data.products.filter(x=>x.active!==false).length;
  el('customersTotal').textContent=data.customers.length;
  el('productionTotal').textContent=data.production.filter(x=>['Diproses','QC'].includes(x.status)).length;
  el('invoicesTotal').textContent=data.invoices.length;
  el('expensesTotal').textContent=money(data.expenses.reduce((n,x)=>n+Number(x.amount||0),0));
  el('paymentsTotal').textContent=money(data.payments.reduce((n,x)=>n+Number(x.amount||0),0));
  el('receivablesTotal').textContent=money(data.invoices.reduce((n,x)=>n+Math.max(0,Number(x.total||0)-Number(x.paid_amount||0)),0));
  const activeCustomers=data.customers.filter(x=>x.status==='Aktif').length;
  el('customerCount')&&(el('customerCount').textContent=data.customers.length);
  el('customerActive')&&(el('customerActive').textContent=activeCustomers);
  el('customerExport')&&(el('customerExport').textContent=data.customers.filter(x=>x.customer_type==='Export').length);
  const activeProducts=data.products.filter(x=>x.active!==false);
  const stockTotal=activeProducts.reduce((n,x)=>n+Number(x.stock||0),0);
  const stockValue=activeProducts.reduce((n,x)=>n+Number(x.stock||0)*Number(x.cost_price||0),0);
  el('productCount')&&(el('productCount').textContent=activeProducts.length);
  el('stockTotal')&&(el('stockTotal').textContent=stockTotal);
  el('lowStock')&&(el('lowStock').textContent=activeProducts.filter(x=>Number(x.stock||0)<=Number(x.min_stock||0)).length);
  el('stockValue')&&(el('stockValue').textContent=money(stockValue));
  const orderValue=o.reduce((n,x)=>n+Number(x.total_amount||0),0);
  el('orderCount')&&(el('orderCount').textContent=groupOrders(o).length);
  el('orderValue')&&(el('orderValue').textContent=money(orderValue));
  el('orderDp')&&(el('orderDp').textContent=money(o.reduce((n,x)=>n+Number(x.dp_amount||0),0)));
  el('orderOutstanding')&&(el('orderOutstanding').textContent=money(o.reduce((n,x)=>n+Math.max(0,Number(x.total_amount||0)-Number(x.dp_amount||0)),0)));
  const todayMs=new Date(today()+'T00:00:00').getTime();
  const dueSoon=o.filter(x=>x.due_date&&x.status!=='Selesai'&&x.status!=='Batal').map(x=>{const d=new Date(x.due_date+'T00:00:00').getTime(),days=Math.ceil((d-todayMs)/86400000);return {...x,days}}).filter(x=>x.days<=7);
  el('orderDueSoon')&&(el('orderDueSoon').textContent=dueSoon.length);
  const alertBox=el('orderAlerts');
  if(alertBox){
    alertBox.hidden=dueSoon.length===0;
    alertBox.innerHTML=dueSoon.sort((a,b)=>a.days-b.days).map(x=>{
      const label=x.days<0?'TERLAMBAT '+Math.abs(x.days)+' hari':x.days===0?'KIRIM HARI INI':x.days===1?'KIRIM BESOK':'Kirim '+x.days+' hari lagi';
      const cls=x.days<0?'danger-alert':x.days<=2?'urgent-alert':'soon-alert';
      return '<div class="order-alert '+cls+'"><b>'+esc(label)+'</b><span>'+esc(x.order_code||'PO')+' · '+esc(x.customer_name||'Customer')+' · '+esc(x.product_name||'Produk')+'</span><small>Target kirim: '+date(x.due_date)+'</small></div>';
    }).join('');
  }
  el('productionCount')&&(el('productionCount').textContent=data.production.length);
  el('productionPlanned')&&(el('productionPlanned').textContent=data.production.reduce((n,x)=>n+Number(x.qty_planned||0),0));
  el('productionCompleted')&&(el('productionCompleted').textContent=data.production.reduce((n,x)=>n+Number(x.qty_completed||0),0));
  el('productionActive')&&(el('productionActive').textContent=data.production.filter(x=>['Diproses','QC'].includes(x.status)).length);
  el('artisanCount')&&(el('artisanCount').textContent=data.artisans.length);
  el('artisanActive')&&(el('artisanActive').textContent=data.artisans.filter(x=>x.status==='Aktif').length);
  el('artisanCapacity')&&(el('artisanCapacity').textContent=data.artisans.filter(x=>x.status==='Aktif').reduce((n,x)=>n+Number(x.daily_capacity||0),0));
  const attToday=data.attendance.filter(x=>x.attendance_date===today());
  el('attToday')&&(el('attToday').textContent=attToday.filter(x=>x.status==='Hadir').length);
  el('attLate')&&(el('attLate').textContent=attToday.filter(x=>x.status==='Terlambat').length);
  el('attLeave')&&(el('attLeave').textContent=attToday.filter(x=>['Izin','Sakit'].includes(x.status)).length);
  const invTotal=data.invoices.reduce((n,x)=>n+Number(x.total||0),0);
  const invPaid=data.invoices.reduce((n,x)=>n+Number(x.paid_amount||0),0);
  el('invoiceCount')&&(el('invoiceCount').textContent=data.invoices.length);
  el('invoiceValue')&&(el('invoiceValue').textContent=money(invTotal));
  el('invoicePaid')&&(el('invoicePaid').textContent=money(invPaid));
  el('invoiceDue')&&(el('invoiceDue').textContent=money(Math.max(0,invTotal-invPaid)));
  el('shipmentCount')&&(el('shipmentCount').textContent=data.exportShipments.length);
  el('shipmentCbm')&&(el('shipmentCbm').textContent=data.exportShipments.reduce((n,x)=>n+Number(x.cbm||0),0).toFixed(2));
  el('shipmentPcs')&&(el('shipmentPcs').textContent=data.exportShipments.reduce((n,x)=>n+Number(x.piece_count||0),0));
  const fobCurrencies=[...new Set(data.exportShipments.map(x=>x.currency||'USD'))];
  el('shipmentFob')&&(el('shipmentFob').textContent=fobCurrencies.length>1?'Multi-currency':new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(data.exportShipments.reduce((n,x)=>n+Number(x.fob_total||0),0))+' '+(fobCurrencies[0]||'USD'));
  renderAgenda();

  el('employeeCount')&&(el('employeeCount').textContent=data.employees.length);el('employeeActive')&&(el('employeeActive').textContent=data.employees.filter(x=>x.status==='Aktif').length);el('employeePayrollBase')&&(el('employeePayrollBase').textContent=money(data.employees.filter(x=>x.status==='Aktif').reduce((n,x)=>n+Number(x.base_salary||0),0)));const payrollTotal=data.payroll.reduce((n,x)=>n+Number(x.net_salary||0),0),payrollPaid=data.payroll.filter(x=>x.payment_status==='Dibayar').reduce((n,x)=>n+Number(x.net_salary||0),0);el('payrollTotal')&&(el('payrollTotal').textContent=money(payrollTotal));el('payrollPaid')&&(el('payrollPaid').textContent=money(payrollPaid));el('payrollDue')&&(el('payrollDue').textContent=money(Math.max(0,payrollTotal-payrollPaid)));el('employeesRows')&&(el('employeesRows').innerHTML=data.employees.map(x=>'<tr><td>'+esc(x.employee_code||'—')+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.division||'—')+'</td><td>'+esc(x.position||'—')+'</td><td>'+esc(x.salary_type||'—')+'</td><td>'+money(x.base_salary)+'</td><td><span class="tag">'+esc(x.status||'—')+'</span></td>'+action('employees',x.id)+'</tr>').join('')||'<tr><td colspan="8">Belum ada karyawan.</td></tr>');el('payrollRows')&&(el('payrollRows').innerHTML=data.payroll.map(x=>'<tr><td>'+date(x.payroll_month)+'</td><td>'+esc(data.employees.find(e=>String(e.id)===String(x.employee_id))?.name||'—')+'</td><td>'+money(x.base_salary)+'</td><td>'+Number(x.overtime_hours||0)+' jam / '+money(x.overtime_amount)+'</td><td>'+money(x.allowance)+'</td><td>'+money(x.deduction)+'</td><td>'+money(x.net_salary)+'</td><td><span class="tag">'+esc(x.payment_status||'—')+'</span></td>'+action('payroll',x.id)+'</tr>').join('')||'<tr><td colspan="9">Belum ada payroll.</td></tr>');
  const groups=groupOrders(o);
  const orderCells=g=>'<td>'+date(g.order_date)+'</td><td>'+esc(g.customer_name)+'</td><td>'+g.items.length+' varian · '+esc(g.items.map(x=>x.product_name).join(', '))+'</td><td>'+money(g.total_amount)+'</td><td><span class="tag">'+esc(g.status||'—')+'</span></td>';
  el('recentOrders').innerHTML=groups.slice(0,5).map(g=>'<tr>'+orderCells(g)+'</tr>').join('')||'<tr><td colspan="5">Belum ada pesanan.</td></tr>';
  el('ordersRows').innerHTML=groups.map(g=>'<tr>'+orderCells(g)+'<td class="actions"><button type="button" class="row-btn" data-action="create-invoice" data-order-code="'+esc(g.order_code)+'">Buat Invoice</button></td></tr>').join('')||'<tr><td colspan="6">Belum ada pesanan.</td></tr>';
  el('customersRows').innerHTML=data.customers.map(x=>'<tr><td>'+esc(x.customer_code||'—')+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.company_name||'—')+'</td><td>'+esc(x.country||'Indonesia')+'</td><td>'+esc(x.customer_type||'—')+'</td><td><span class="tag">'+esc(x.status||'—')+'</span></td>'+action('customers',x.id)+'</tr>').join('')||'<tr><td colspan="7">Belum ada customer.</td></tr>';
  if(typeof window.renderBuyerEnhancements==='function')window.renderBuyerEnhancements();
  el('productsRows').innerHTML=data.products.map(x=>'<tr><td>'+esc(x.sku)+'</td><td>'+(x.image_url?'<img class="product-thumb" src="'+esc(x.image_url)+'" alt="'+esc(x.name)+'">':'<span class="product-thumb-empty">📷</span>')+'</td><td><b>'+esc(x.name)+'</b><br><small>'+esc(x.material||x.category||'')+'</small></td><td>'+money(x.selling_price)+'</td><td>'+Number(x.stock||0)+'</td><td>'+Number(x.min_stock||0)+'</td>'+action('products',x.id)+'</tr>').join('')||'<tr><td colspan="7">Belum ada produk.</td></tr>';
  el('productionRows').innerHTML=data.production.map(x=>'<tr><td>'+esc(x.production_code)+'</td><td>'+esc(data.products.find(p=>String(p.id)===String(x.product_id))?.name||x.product_name||'—')+'</td><td>'+Number(x.qty_planned||0)+' / '+Number(x.qty_completed||0)+'</td><td>'+esc(data.artisans.find(a=>String(a.id)===String(x.artisan_id))?.name||'—')+'</td><td>'+date(x.due_date)+'</td><td><span class="tag">'+esc(x.status||'—')+'</span></td>'+action('production_orders',x.id)+'</tr>').join('')||'<tr><td colspan="7">Belum ada produksi.</td></tr>';
  el('artisansRows').innerHTML=data.artisans.map(x=>'<tr><td>'+esc(x.artisan_code||'—')+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.skill||'—')+'</td><td>'+Number(x.daily_capacity||0)+'</td><td><span class="tag">'+esc(x.status||'—')+'</span></td>'+action('artisans',x.id)+'</tr>').join('')||'<tr><td colspan="6">Belum ada pengrajin.</td></tr>';
  el('attendanceRows').innerHTML=data.attendance.map(x=>'<tr><td>'+esc(x.employee_name)+'</td><td>'+esc(x.division||'—')+'</td><td>'+date(x.attendance_date)+'</td><td>'+time(x.check_in)+'</td><td>'+time(x.check_out)+'</td><td><span class="tag">'+esc(x.status||'—')+'</span></td><td>'+(x.check_in&&!x.check_out?'<button type="button" class="row-btn" data-action="checkout" data-id="'+x.id+'">Pulang</button>':'')+'<button type="button" class="row-btn" data-action="edit" data-table="attendance" data-id="'+x.id+'">Edit</button><button type="button" class="row-btn danger" data-action="delete" data-table="attendance" data-id="'+x.id+'">Hapus</button></td></tr>').join('')||'<tr><td colspan="7">Belum ada absensi.</td></tr>';
  el('invoicesRows').innerHTML=data.invoices.map(x=>'<tr><td>'+esc(x.invoice_no)+'</td><td>'+date(x.issue_date)+'</td><td>'+date(x.due_date)+'</td><td>'+money(x.total)+'</td><td>'+money(x.paid_amount)+'</td><td><span class="tag">'+esc(x.status||'—')+'</span></td>'+action('invoices',x.id,'<button type="button" class="row-btn" data-action="print" data-id="'+x.id+'">Print</button>')+'</tr>').join('')||'<tr><td colspan="7">Belum ada invoice.</td></tr>';
  el('exportRows').innerHTML=data.exportShipments.map(x=>'<tr><td>'+esc(x.shipment_code)+'</td><td>'+esc(x.country||'—')+'</td><td>'+esc(x.destination||'—')+'</td><td>'+Number(x.cbm||0)+'</td><td>'+Number(x.carton_count||0)+'</td><td>'+Number(x.piece_count||0)+'</td><td>'+Number(x.fob_total||0)+' '+esc(x.currency||'USD')+'</td><td><span class="tag">'+esc(x.status||'—')+'</span></td>'+action('export_shipments',x.id)+'</tr>').join('')||'<tr><td colspan="9">Belum ada shipment.</td></tr>';
  el('paymentsRows').innerHTML=data.payments.slice(0,30).map(x=>'<tr><td>'+date(x.payment_date)+'</td><td>'+esc(data.invoices.find(i=>String(i.id)===String(x.invoice_id))?.invoice_no||'—')+'</td><td>'+esc(data.orders.find(o=>String(o.id)===String(x.order_id))?.order_code||'—')+'</td><td>'+money(x.amount)+'</td><td>'+esc(x.payment_method||'—')+'</td><td>'+esc(x.reference_no||'—')+'</td>'+action('payments',x.id)+'</tr>').join('')||'<tr><td colspan="7">Belum ada pembayaran.</td></tr>';
  el('expensesRows').innerHTML=data.expenses.slice(0,30).map(x=>'<tr><td>'+date(x.expense_date)+'</td><td>'+esc(x.category)+'</td><td>'+esc(x.description)+'</td><td>'+esc(x.payment_method||'—')+'</td><td>'+money(x.amount)+'</td>'+action('expenses',x.id)+'</tr>').join('')||'<tr><td colspan="6">Belum ada pengeluaran.</td></tr>';
  el('targetsRows').innerHTML=data.targets.map(t=>{const total=Number(t.target_value||0),cur=Number(t.current_value||0),pct=total?Math.min(100,Math.round(cur/total*100)):0;return '<article class="panel target"><h3>'+esc(t.title)+'</h3><p>'+new Intl.NumberFormat('id-ID').format(cur)+' '+esc(t.unit||'Rp')+' dari '+new Intl.NumberFormat('id-ID').format(total)+' '+esc(t.unit||'Rp')+' · '+esc(t.period_label||'')+'</p><div class="bar"><i style="width:'+pct+'%"></i></div><p><b>'+pct+'% tercapai</b></p>'+action('business_targets',t.id)+'</article>'}).join('')||'<section class="panel"><p>Belum ada target.</p></section>';
  addActions();
  renderAiApprovals();
}

async function load(){
  const q={
    orders:db.from('orders').select('*').order('created_at',{ascending:false}),
    attendance:db.from('attendance').select('*').order('attendance_date',{ascending:false}),
    targets:db.from('business_targets').select('*').order('created_at',{ascending:false}),
    customers:db.from('customers').select('*').order('created_at',{ascending:false}),
    products:db.from('products').select('*').order('created_at',{ascending:false}),
    production:db.from('production_orders').select('*').order('created_at',{ascending:false}),
    artisans:db.from('artisans').select('*').order('created_at',{ascending:false}),
    artisanRates:db.from('artisan_product_rates').select('*').order('created_at',{ascending:false}),
    invoices:db.from('invoices').select('*').order('created_at',{ascending:false}),
    exportShipments:db.from('export_shipments').select('*').order('created_at',{ascending:false}),
    expenses:db.from('expenses').select('*').order('expense_date',{ascending:false}),
    payments:db.from('payments').select('*').order('payment_date',{ascending:false}),
    settings:db.from('app_settings').select('*').eq('id','company').maybeSingle(),
    employees:db.from('employees').select('*').order('created_at',{ascending:false}),payroll:db.from('payroll').select('*').order('payroll_month',{ascending:false}),agenda:db.from('agenda_events').select('*').order('agenda_date',{ascending:true}).order('start_time',{ascending:true}),aiTasks:db.from('ai_tasks').select('*').order('created_at',{ascending:false}).limit(200),aiTeam:db.from('ai_team_members').select('agent_key,name,role,department')
  };
  const es=Object.entries(q),rs=await Promise.all(es.map(([,x])=>x)),bad=rs.find(x=>x.error);
  if(bad){console.error(bad.error);msg('settingsMessage',bad.error.message||'Data belum bisa dimuat.');return false}
  es.forEach(([k],i)=>{if(k!=='settings')data[k]=rs[i].data||[]});
  const st=rs[es.findIndex(x=>x[0]==='settings')].data;const {data:{user:currentUser}}=await db.auth.getUser();currentUserId=currentUser?.id||null;if(currentUser){const rr=await db.from('user_roles').select('role').eq('user_id',currentUser.id).maybeSingle();if(rr.data?.role)data.role=rr.data.role;else await db.from('user_roles').insert({user_id:currentUser.id,role:'Owner/Admin'});}document.querySelectorAll('[data-role]').forEach(a=>a.hidden=!a.dataset.role.split(',').includes(data.role));
  data.companySettings=st||{company_name:'Rindik Art',admin_name:''};
  data.agenda=rs[es.findIndex(x=>x[0]==='agenda')].data||[];
  data.aiTasks=rs[es.findIndex(x=>x[0]==='aiTasks')].data||[];
  data.aiTeam=rs[es.findIndex(x=>x[0]==='aiTeam')].data||[];
  if(st){el('companyName').value=st.company_name||'Rindik Art';el('adminName').value=st.admin_name||'';el('companyAddress').value=st.company_address||'';el('companyPhone').value=st.company_phone||'';el('companyEmail').value=st.company_email||'';el('companyWebsite').value=st.company_website||'';el('instagram').value=st.instagram||'';el('bankName').value=st.bank_name||'';el('bankAccount').value=st.bank_account||'';el('bankHolder').value=st.bank_holder||'';el('tagline').value=st.tagline||'';el('headerName').textContent=st.company_name||'Rindik Art'}
  render();msg('settingsMessage','');return true;
}

async function syncInvoicePayments(invoiceId){
  if(!invoiceId)return;
  const {data:rows,error}=await db.from('payments').select('amount').eq('invoice_id',invoiceId);
  if(error){console.error(error);return}
  const inv=data.invoices.find(x=>String(x.id)===String(invoiceId));if(!inv)return;
  const linkedOrder=data.orders.find(x=>String(x.id)===String(inv.order_id));
  const baseDp=linkedOrder?data.orders.filter(x=>String(x.order_code||x.id)===String(linkedOrder.order_code||linkedOrder.id)).reduce((n,x)=>n+Number(x.dp_amount||0),0):0;
  const paid=baseDp+(rows||[]).reduce((n,x)=>n+Number(x.amount||0),0);
  const total=Number(inv.total||0);
  const status=paid<=0?'Draft':paid>=total?'Lunas':'Sebagian';
  const {error:e}=await db.from('invoices').update({paid_amount:Math.min(paid,total),status,updated_at:new Date().toISOString()}).eq('id',invoiceId);
  if(e)console.error(e);
}

document.addEventListener('input',e=>{
  const input=e.target.closest('.relation-search'); if(!input)return;
  const list=el(input.getAttribute('list')); const hidden=input.parentElement.querySelector('input[type="hidden"]');
  if(!list||!hidden)return;
  const val=input.value.trim().toLowerCase();
  const opt=[...list.options].find(o=>String(o.value).trim().toLowerCase()===val);
  hidden.value=opt?.dataset.id||'';
  if(!opt&&val==='')hidden.value='';
});
document.addEventListener('change',e=>{
  const input=e.target.closest('.relation-search'); if(!input)return;
  const list=el(input.getAttribute('list')); const hidden=input.parentElement.querySelector('input[type="hidden"]');
  if(!list||!hidden)return;
  const val=input.value.trim().toLowerCase();
  const opt=[...list.options].find(o=>String(o.value).trim().toLowerCase()===val);
  if(opt)hidden.value=opt.dataset.id;
});
el('cancelModal')?.addEventListener('click',()=>{el('modal').hidden=true;editingId=null;activeForm='';el('dataForm').reset();msg('formMessage','')});
el('dataForm').onsubmit=async e=>{
  e.preventDefault();
  msg('formMessage','Menyimpan...');
  const f=forms[activeForm];
  const relationRequired=[...e.target.querySelectorAll('.relation-search')].filter(x=>x.required);
  for(const input of relationRequired){
    const hidden=input.parentElement.querySelector('input[type="hidden"]');
    if(!hidden?.value){msg('formMessage','Pilih data dari hasil pencarian untuk: '+(input.closest('label')?.firstChild?.textContent||'data'));input.focus();return}
  }
  const raw=Object.fromEntries(new FormData(e.target));
  const photoFile=raw.image_file instanceof File && raw.image_file.size ? raw.image_file : null;
  delete raw.image_file;
  Object.keys(raw).forEach(k=>{if(raw[k]==='')delete raw[k]});
  if(activeForm==='product'&&photoFile){
    msg('formMessage','Mengunggah foto produk...');
    const safeSku=String(raw.sku||editingId||'product').replace(/[^a-zA-Z0-9_-]/g,'-');
    const ext=(photoFile.name.split('.').pop()||'jpg').toLowerCase();
    const path=safeSku+'-'+Date.now()+'.'+ext;
    const up=await db.storage.from('product-images').upload(path,photoFile,{upsert:true,contentType:photoFile.type||'image/jpeg',cacheControl:'31536000'});
    if(up.error){msg('formMessage','Foto gagal diunggah: '+up.error.message);return}
    const pub=db.storage.from('product-images').getPublicUrl(up.data.path);
    raw.image_url=pub.data.publicUrl;
  }
  let multiOrderRows=null;
  if(activeForm==='order'&&!editingId){
    let lines=[];try{lines=JSON.parse(raw.lines_json||'[]')}catch(_){}
    delete raw.lines_json;
    const cust=data.customers.find(x=>String(x.id)===String(raw.customer_id));
    if(!cust){msg('formMessage','Pilih customer dari hasil pencarian.');return;}
    if(!lines.length){msg('formMessage','Tambahkan minimal satu produk.');return;}
    if(lines.some(x=>!data.products.some(p=>String(p.sku)===String(x.sku))||x.quantity<1)){msg('formMessage','Periksa pilihan produk dan jumlah setiap baris.');return;}
    const code=raw.order_code||('PO-'+today().replaceAll('-','')+'-'+String(data.orders.length+1).padStart(3,'0'));
    const dp=Number(raw.dp_amount||0);
    multiOrderRows=lines.map((line,i)=>{const p=data.products.find(x=>String(x.sku)===String(line.sku));return {...raw,order_code:code,customer_name:cust.name,product_name:p.name,sku:p.sku,quantity:Number(line.quantity),unit_price:Number(line.unit_price),total_amount:Number(line.quantity)*Number(line.unit_price),dp_amount:i===0?dp:0,created_at:new Date().toISOString()};});
  }else if(activeForm==='order'){
    raw.order_date=raw.order_date||today();raw.quantity=Number(raw.quantity||1);raw.unit_price=Number(raw.unit_price||0);
    raw.total_amount=raw.quantity*raw.unit_price;raw.dp_amount=Number(raw.dp_amount||0);
    const cust=data.customers.find(x=>String(x.id)===String(raw.customer_id));
    const prod=data.products.find(x=>String(x.sku)===String(raw.sku));
    if(!cust||!prod){msg('formMessage','Pilih customer dan produk yang valid.');return}
    raw.customer_name=cust.name;raw.product_name=prod.name;
  }
  if(activeForm==='employee'){if(!raw.employee_code)raw.employee_code='EMP-'+String(data.employees.length+1).padStart(3,'0');raw.salary_type=raw.salary_type||'Harian';}if(activeForm==='payroll'){raw.base_salary=Number(raw.base_salary||0);raw.overtime_hours=Number(raw.overtime_hours||0);raw.overtime_amount=Number(raw.overtime_amount||0);raw.allowance=Number(raw.allowance||0);raw.deduction=Number(raw.deduction||0);raw.net_salary=raw.base_salary+raw.overtime_amount+raw.allowance-raw.deduction}if(activeForm==='product'){
    raw.cost_price=Number(raw.cost_price||0);raw.selling_price=Number(raw.selling_price||0);raw.stock=Number(raw.stock||0);raw.min_stock=Number(raw.min_stock||0);raw.active=raw.active!=='Tidak';
  }
  if(activeForm==='customer'&&!raw.customer_code)raw.customer_code='CUS-'+String(data.customers.length+1).padStart(3,'0');
  if(activeForm==='invoice'){raw.subtotal=Number(raw.subtotal||0);raw.shipping_cost=Number(raw.shipping_cost||0);raw.discount=Number(raw.discount||0);raw.total=Number(raw.total||0);raw.paid_amount=Number(raw.paid_amount||0)}
  if(activeForm==='payment'){raw.amount=Number(raw.amount||0);raw.payment_date=raw.payment_date||today()}
  if(activeForm==='expense')raw.amount=Number(raw.amount||0);
  if(activeForm==='target'){raw.target_value=Number(raw.target_value||0);raw.current_value=Number(raw.current_value||0)}
  if(activeForm==='attendance'){raw.attendance_date=raw.attendance_date||today();if(raw.check_in)raw.check_in=new Date(raw.check_in).toISOString();if(raw.check_out)raw.check_out=new Date(raw.check_out).toISOString();if(['Hadir','Terlambat'].includes(raw.status)&&!editingId&&!raw.check_in)raw.check_in=new Date().toISOString()}
  if(activeForm==='production'){
    raw.qty_planned=Number(raw.qty_planned||0);raw.qty_completed=Number(raw.qty_completed||0);raw.purchase_price=Number(raw.purchase_price||0);raw.purchase_total=raw.qty_planned*raw.purchase_price;
    const p=data.products.find(x=>String(x.id)===String(raw.product_id));if(p){raw.product_name=p.name}
    const a=data.artisans.find(x=>String(x.id)===String(raw.artisan_id));
    if(a&&raw.product_id&&raw.purchase_price>=0){
      await db.from('artisan_product_rates').upsert({artisan_id:a.id,product_id:raw.product_id,purchase_price:raw.purchase_price,unit:'pcs',active:true,updated_at:new Date().toISOString()},{onConflict:'artisan_id,product_id'});
    }
  }
  if(activeForm==='attendance'){
    const emp=data.employees.find(x=>String(x.id)===String(raw.employee_id));
    if(emp){raw.employee_name=emp.name;raw.division=emp.division||emp.position||'';}
  }
  if(activeForm==='export'){
    raw.cbm=Number(raw.cbm||0);raw.carton_count=Number(raw.carton_count||0);raw.piece_count=Number(raw.piece_count||0);raw.fob_total=Number(raw.fob_total||0);
    const c=data.customers.find(x=>String(x.id)===String(raw.customer_id));if(c&&!raw.country)raw.country=c.country||'';
  }
  if(!editingId && activeForm==='production'&&!raw.production_code)raw.production_code='PRD-'+today().replaceAll('-','')+'-'+String(data.production.length+1).padStart(3,'0');
  if(!editingId && activeForm==='invoice'&&!raw.invoice_no)raw.invoice_no='INV-'+today().replaceAll('-','')+'-'+String(data.invoices.length+1).padStart(3,'0');
  if(!editingId && activeForm==='export'&&!raw.shipment_code)raw.shipment_code='SHP-'+today().replaceAll('-','')+'-'+String(data.exportShipments.length+1).padStart(3,'0');

  const payload=noUpdatedAt.has(f.table)?raw:{...raw,updated_at:new Date().toISOString()};
  let error=null;
  if(multiOrderRows){const result=await db.from('orders').insert(multiOrderRows);error=result.error;}
  else{const query=editingId?db.from(f.table).update(payload).eq('id',editingId):db.from(f.table).insert(payload);const result=await query;error=result.error;}
  if(error){console.error(error);msg('formMessage','Gagal menyimpan: '+error.message);return}
  if(activeForm==='payment'&&raw.invoice_id)await syncInvoicePayments(raw.invoice_id);
  el('modal').hidden=true;editingId=null;e.target.reset();await load();
};

let calendarCursor=new Date(new Date().getFullYear(),new Date().getMonth(),1);const agendaDateTime=a=>new Date(a.agenda_date+'T'+(a.start_time||'00:00:00'));
function renderAgenda(){const now=new Date(),upcoming=data.agenda.filter(a=>a.status!=='Batal'&&a.status!=='Selesai'&&agendaDateTime(a)>=now).sort((a,b)=>agendaDateTime(a)-agendaDateTime(b)).slice(0,8);const shipmentAlerts=data.orders.filter(x=>x.due_date&&x.status!=='Selesai'&&x.status!=='Batal').map(x=>{const d=new Date(x.due_date+'T00:00:00');return {...x,days:Math.ceil((d-new Date(today()+'T00:00:00'))/86400000)}}).filter(x=>x.days<=7);const p=el('notificationPanel');if(p){const items=[];upcoming.slice(0,5).forEach(a=>items.push('<div class="notice"><b>🔔 '+esc(a.title)+'</b><span>'+date(a.agenda_date)+(a.start_time?' · '+String(a.start_time).slice(0,5):'')+' · '+esc(a.category||'Agenda')+'</span></div>'));shipmentAlerts.slice(0,5).forEach(x=>items.push('<div class="notice shipment"><b>📦 '+esc(x.days<0?'Pesanan terlambat':x.days===0?'Pengiriman hari ini':x.days===1?'Pengiriman besok':'Pengiriman '+x.days+' hari lagi')+'</b><span>'+esc(x.order_code||'PO')+' · '+esc(x.customer_name||'Customer')+'</span></div>'));p.innerHTML=items.length?'<div class="notice-title">🔔 Pusat Notifikasi</div>'+items.join(''):'<div class="notice quiet">✓ Tidak ada agenda atau deadline yang perlu perhatian saat ini.</div>'}const rows=el('agendaRows');if(rows)rows.innerHTML=data.agenda.slice().sort((a,b)=>agendaDateTime(a)-agendaDateTime(b)).map(a=>'<tr><td>'+date(a.agenda_date)+'</td><td>'+esc(a.start_time?String(a.start_time).slice(0,5):'—')+'</td><td><b>'+esc(a.title)+'</b><br><small>'+esc(a.notes||'')+'</small></td><td>'+esc(a.category||'Agenda')+'</td><td><span class="tag">'+esc(a.status||'Terjadwal')+'</span></td>'+action('agenda_events',a.id)+'</tr>').join('')||'<tr><td colspan="6">Belum ada agenda.</td></tr>';renderCalendar();if(document.visibilityState==='visible')maybeBrowserNotify(upcoming,shipmentAlerts)}
function renderCalendar(){const y=calendarCursor.getFullYear(),m=calendarCursor.getMonth(),first=new Date(y,m,1),days=new Date(y,m+1,0).getDate(),start=(first.getDay()+6)%7;el('calendarTitle').textContent=first.toLocaleDateString('id-ID',{month:'long',year:'numeric'});const names=['Sen','Sel','Rab','Kam','Jum','Sab','Min'];let h=names.map(n=>'<div class="cal-name">'+n+'</div>').join('');for(let i=0;i<start;i++)h+='<div class="cal-day empty"></div>';for(let d=1;d<=days;d++){const ds=new Date(y,m,d).toLocaleDateString('en-CA'),list=data.agenda.filter(a=>a.agenda_date===ds&&a.status!=='Batal');h+='<div class="cal-day '+(ds===today()?'today':'')+'"><b>'+d+'</b>'+list.slice(0,3).map(a=>'<span>'+esc(a.start_time?String(a.start_time).slice(0,5)+' ':'')+esc(a.title)+'</span>').join('')+(list.length>3?'<small>+'+(list.length-3)+' agenda</small>':'')+'</div>'}el('calendarGrid').innerHTML=h}
let notifiedKeys=new Set();function maybeBrowserNotify(upcoming,shipmentAlerts){if(!('Notification'in window)||Notification.permission!=='granted')return;const now=Date.now();upcoming.forEach(a=>{const dt=agendaDateTime(a),minutes=Number(a.reminder_minutes??60),key='a:'+a.id+':'+a.agenda_date+':'+a.start_time;if(now>=dt.getTime()-minutes*60000&&now<=dt.getTime()+10*60000&&!notifiedKeys.has(key)){new Notification('Rindik Art — Pengingat',{body:a.title+' · '+date(a.agenda_date)+(a.start_time?' '+String(a.start_time).slice(0,5):'')});notifiedKeys.add(key)}});shipmentAlerts.filter(x=>x.days<=2).forEach(x=>{const key='s:'+x.id+':'+x.due_date;if(!notifiedKeys.has(key)){new Notification('Rindik Art — Deadline Pengiriman',{body:(x.order_code||'PO')+' · '+(x.customer_name||'Customer')+' · '+(x.days<0?'Terlambat':x.days===0?'Hari ini':x.days+' hari lagi')});notifiedKeys.add(key)}})}

document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openForm(b.dataset.open));

function qrPayload(artisan){return 'RINDIK-ABSEN|'+artisan.id+'|'+(artisan.artisan_code||'')+'|'+encodeURIComponent(artisan.name||'')}
let qrLibPromise=null,scannerLibPromise=null;
function loadExternalScript(src){
  return new Promise((resolve,reject)=>{
    const existing=document.querySelector('script[data-rindik-lib="'+src+'"]');
    if(existing){existing.addEventListener('load',()=>resolve(),{once:true});existing.addEventListener('error',reject,{once:true});return}
    const s=document.createElement('script');s.src=src;s.async=true;s.dataset.rindikLib=src;
    s.onload=()=>resolve();s.onerror=reject;document.head.appendChild(s);
  });
}
async function ensureQrLib(){
  if(window.QRCode)return window.QRCode;
  if(!qrLibPromise)qrLibPromise=loadExternalScript('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js');
  await qrLibPromise;return window.QRCode;
}
async function ensureScannerLib(){
  if(window.Html5Qrcode)return window.Html5Qrcode;
  if(!scannerLibPromise)scannerLibPromise=loadExternalScript('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js');
  await scannerLibPromise;return window.Html5Qrcode;
}
async function showQrForArtisan(id){
  const a=data.artisans.find(x=>String(x.id)===String(id));if(!a)return;
  const box=el('qrCode');box.innerHTML='';
  el('qrTitle').textContent='QR Absensi — '+(a.name||'Pengrajin');
  el('qrSub').textContent=(a.artisan_code||'')+' · Scan untuk check-in / check-out';
  try{
    await ensureQrLib();
    new QRCode(box,{text:qrPayload(a),width:220,height:220,colorDark:'#20362d',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
    el('qrModal').hidden=false;
  }catch(e){msg('scanMessage','QR belum dapat dimuat. Periksa koneksi internet lalu coba lagi.')}
}
let qrScanner=null,scannerRunning=false;
async function stopQrScanner(){
  if(qrScanner&&scannerRunning){try{await qrScanner.stop();await qrScanner.clear()}catch(e){console.warn(e)}}
  qrScanner=null;scannerRunning=false;
}
async function handleAttendanceQr(text){
  const p=String(text||'').split('|');if(p[0]!=='RINDIK-ABSEN'||!p[1]){msg('scanMessage','QR tidak dikenali sebagai QR Absensi Rindik Art.');return}
  const a=data.artisans.find(x=>String(x.id)===String(p[1]));
  if(!a){msg('scanMessage','Data pengrajin untuk QR ini tidak ditemukan.');return}
  msg('scanMessage','Memproses absensi '+a.name+'...');
  const {data:todayRows,error}=await db.from('attendance').select('*').eq('attendance_date',today()).eq('employee_name',a.name).order('created_at',{ascending:false}).limit(1);
  if(error){msg('scanMessage','Gagal membaca absensi: '+error.message);return}
  const open=todayRows?.find(x=>!x.check_out);
  if(open){
    const {error:e}=await db.from('attendance').update({check_out:new Date().toISOString()}).eq('id',open.id);
    if(e)msg('scanMessage','Gagal check-out: '+e.message);else{msg('scanMessage','✓ '+a.name+' berhasil check-out.');await load();setTimeout(()=>{el('scannerModal').hidden=true;stopQrScanner()},700)}
  }else{
    const {error:e}=await db.from('attendance').insert({employee_name:a.name,division:a.division||'',attendance_date:today(),check_in:new Date().toISOString(),status:'Hadir',notes:'Absensi QR'});
    if(e)msg('scanMessage','Gagal check-in: '+e.message);else{msg('scanMessage','✓ '+a.name+' berhasil check-in.');await load();setTimeout(()=>{el('scannerModal').hidden=true;stopQrScanner()},700)}
  }
}
async function startQrScanner(){
  try{await ensureScannerLib()}catch(e){msg('scanMessage','Scanner belum dapat dimuat. Periksa koneksi internet lalu coba lagi.');return}
  await stopQrScanner();
  qrScanner=new Html5Qrcode('qr-reader');scannerRunning=true;
  try{
    await qrScanner.start({facingMode:'environment'},{fps:10,qrbox:{width:250,height:250}},handleAttendanceQr,()=>{});
  }catch(e){
    scannerRunning=false;msg('scanMessage','Kamera tidak dapat dibuka. Izinkan akses kamera di browser, lalu coba lagi.');
  }
}
el('scanAttendanceBtn')?.addEventListener('click',()=>{el('scannerModal').hidden=false;msg('scanMessage','Arahkan kamera ke QR karyawan.');setTimeout(startQrScanner,150)});
el('closeScanner')?.addEventListener('click',()=>{el('scannerModal').hidden=true;stopQrScanner()});
el('stopScanner')?.addEventListener('click',()=>{el('scannerModal').hidden=true;stopQrScanner()});
el('closeQrModal')?.addEventListener('click',()=>{el('qrModal').hidden=true});
el('printQrBtn')?.addEventListener('click',()=>window.print());

el('closeModal').onclick=()=>{el('modal').hidden=true;editingId=null};
el('prevMonth')?.addEventListener('click',()=>{calendarCursor.setMonth(calendarCursor.getMonth()-1);renderCalendar()});
el('nextMonth')?.addEventListener('click',()=>{calendarCursor.setMonth(calendarCursor.getMonth()+1);renderCalendar()});
el('requestNotify')?.addEventListener('click',async()=>{if(!('Notification'in window)){alert('Browser tidak mendukung notifikasi.');return}const p=await Notification.requestPermission();alert(p==='granted'?'✓ Notifikasi aktif.':'Notifikasi belum diizinkan.');renderAgenda()});

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  const act=b.dataset.action,id=b.dataset.id,table=b.dataset.table;
  if(act==='edit'){
    const key={production_orders:'production',export_shipments:'export',business_targets:'target',orders:'order',employees:'employee',payroll:'payrollForm',customers:'customer',products:'product',artisans:'artisan',attendance:'attendance',invoices:'invoice',expenses:'expense',payments:'payment',agenda_events:'agenda'}[table] || Object.keys(forms).find(k=>forms[k].table===table);
    const row=key?data[{production:'production',export:'export',target:'targets',order:'orders',payrollForm:'payroll',customer:'customers',product:'products',artisan:'artisans',attendance:'attendance',invoice:'invoices',expense:'expenses',payment:'payments',agenda:'agenda'}[key]||key]?.find(x=>String(x.id)===String(id)):null;
    if(row){openForm(key,row);setTimeout(()=>{el('formMessage')&&msg('formMessage','Data dimuat. Silakan ubah kolom yang diperlukan lalu tekan Simpan.');},0);}
    else console.warn('Data edit tidak ditemukan',table,id);
  }
  if(act==='delete'){
    if(!confirm('Hapus data ini? Tindakan ini tidak dapat dibatalkan.'))return;
    const oldPayment=table==='payments'?data.payments.find(x=>String(x.id)===String(id)):null;
    const {error}=await db.from(table).delete().eq('id',id);
    if(error){alert('Gagal menghapus: '+error.message);return}
    if(oldPayment?.invoice_id)await syncInvoicePayments(oldPayment.invoice_id);
    await load();
  }
  if(act==='checkout'){
    const {error}=await db.from('attendance').update({check_out:new Date().toISOString()}).eq('id',id);
    if(error)alert(error.message);else await load();
  }
  if(act==='print')printInvoice(id);
  if(act==='create-invoice')createInvoiceForOrderGroup(b.dataset.orderCode);
  if(act==='qr')showQrForArtisan(id);
});

function oldPrintInvoice(id){
  const x=data.invoices.find(v=>String(v.id)===String(id));if(!x)return;
  const w=window.open('','_blank','width=900,height=1000');if(!w){alert('Izinkan pop-up untuk mencetak invoice.');return}
  const c=data.customers.find(v=>String(v.id)===String(x.customer_id));
  const o=data.orders.find(v=>String(v.id)===String(x.order_id));
  w.document.write('<!doctype html><html><head><title>'+esc(x.invoice_no)+'</title><style>@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;color:#20362d;margin:0}.head{display:flex;justify-content:space-between;border-bottom:2px solid #315646;padding-bottom:16px}.logo{width:220px;height:75px;object-fit:contain;object-position:left}.meta{text-align:right;font-size:12px}.title{font-size:28px;letter-spacing:2px;margin:25px 0 8px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:20px 0}.box{border:1px solid #ddd;padding:14px;border-radius:6px}.items{width:100%;border-collapse:collapse;margin-top:20px}.items th,.items td{border-bottom:1px solid #ddd;padding:10px;text-align:left}.total{margin-left:auto;width:330px;margin-top:25px}.total div{display:flex;justify-content:space-between;padding:7px}.grand{font-size:18px;font-weight:bold;border-top:2px solid #315646}.foot{margin-top:70px;border-top:1px solid #ddd;padding-top:15px;font-size:11px;text-align:center;color:#65736a}</style></head><body><div class="head"><img class="logo" src="https://app.rindikartshop.com/rindik-art-logo.svg"><div class="meta"><b>INVOICE</b><br>'+esc(x.invoice_no)+'<br>'+date(x.issue_date)+'<br>Jatuh tempo: '+date(x.due_date)+'</div></div><h1 class="title">INVOICE</h1><div class="grid"><div class="box"><b>BILL TO</b><br>'+esc(c?.name||x.customer_id||'Customer / Buyer')+'<br>'+esc(c?.company_name||'')+'<br>'+esc(c?.country||'')+'</div><div class="box"><b>PESANAN</b><br>'+esc(o?.order_code||x.order_id||'—')+'<br>STATUS: '+esc(x.status||'—')+'</div></div><table class="items"><tr><th>DESKRIPSI</th><th>JUMLAH</th></tr><tr><td>Subtotal</td><td>'+money(x.subtotal)+'</td></tr><tr><td>Ongkir</td><td>'+money(x.shipping_cost)+'</td></tr><tr><td>Diskon</td><td>- '+money(x.discount)+'</td></tr></table><div class="total"><div><span>Total</span><b>'+money(x.total)+'</b></div><div><span>Sudah dibayar</span><span>'+money(x.paid_amount)+'</span></div><div class="grand"><span>Sisa</span><span>'+money(Number(x.total||0)-Number(x.paid_amount||0))+'</span></div></div><div class="foot">PT Dunia Kerajinan Rotan Lombok · Rindik Art<br>Jl. Pendem, Kec. Janapria, Lombok Tengah, NTB · rindikartshop@gmail.com · WhatsApp 0878-5558-3831<br>Crafted With Love & Care</div><script>setTimeout(()=>window.print(),300)</script></body></html>');
  w.document.close();
}

el('settingsForm').onsubmit=async e=>{
  e.preventDefault();msg('settingsMessage','Menyimpan...');
  const {error}=await db.from('app_settings').upsert({id:'company',company_name:el('companyName').value.trim(),admin_name:el('adminName').value.trim(),company_address:el('companyAddress').value.trim(),company_phone:el('companyPhone').value.trim(),company_email:el('companyEmail').value.trim(),company_website:el('companyWebsite').value.trim(),instagram:el('instagram').value.trim(),bank_name:el('bankName').value.trim(),bank_account:el('bankAccount').value.trim(),bank_holder:el('bankHolder').value.trim(),tagline:el('tagline').value.trim(),updated_at:new Date().toISOString()});
  msg('settingsMessage',error?'Gagal: '+error.message:'✓ Pengaturan tersimpan.');if(!error)await load();
};
el('passwordToggle').onclick=()=>{const p=el('password'),show=p.type==='password';p.type=show?'text':'password';el('passwordToggle').textContent=show?'Sembunyikan':'Tampilkan'};
el('authSwitch').onclick=()=>{mode=mode==='login'?'signup':'login';el('authTitle').textContent=mode==='login'?'Masuk ke Rindik Art':'Buat Akun Rindik Art';el('authDescription').textContent=mode==='login'?'Kelola data perusahaan dengan aman dari perangkat mana pun.':'Daftarkan akun untuk mengakses aplikasi operasional.';el('password').autocomplete=mode==='login'?'current-password':'new-password';el('authButton').textContent=mode==='login'?'Masuk':'Daftar';el('authSwitch').textContent=mode==='login'?'Belum punya akun? Daftar':'Sudah punya akun? Masuk';el('forgotButton').hidden=mode!=='login';msg('authMessage','')};
el('forgotButton').onclick=async()=>{const email=el('email').value.trim().toLowerCase();if(!email){msg('authMessage','Masukkan email terlebih dahulu.');return}msg('authMessage','Mengirim email pemulihan...');const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:'https://app.rindikartshop.com/reset-password'});msg('authMessage',error?error.message:'Email pemulihan dikirim. Periksa inbox/spam.')};
el('authForm').onsubmit=async e=>{e.preventDefault();msg('authMessage','Memproses...');const email=el('email').value.trim().toLowerCase(),password=el('password').value;const r=mode==='login'?await db.auth.signInWithPassword({email,password}):await db.auth.signUp({email,password,options:{emailRedirectTo:'https://app.rindikartshop.com/'}});if(r.error){const code=r.error.code||r.error.name||'AUTH_ERROR';const status=r.error.status?' HTTP '+r.error.status:'';console.error(r.error);msg('authMessage','Auth error ['+code+']'+status+': '+(r.error.message||'Permintaan login ditolak.'));el('password').value='';return}if(mode==='signup')msg('authMessage',r.data.session?'Akun berhasil dibuat.':'Periksa email untuk konfirmasi akun, lalu masuk.');else if(r.data?.session)msg('authMessage','✓ Login berhasil. Memuat aplikasi...');else msg('authMessage','Login berhasil tetapi sesi tidak terbentuk.')};
el('recoveryForm').onsubmit=async e=>{e.preventDefault();const p=el('newPassword').value,p2=el('newPassword2').value;if(p.length<8){msg('recoveryMessage','Kata sandi minimal 8 karakter.');return}if(p!==p2){msg('recoveryMessage','Kata sandi tidak sama.');return}msg('recoveryMessage','Menyimpan...');const {error}=await db.auth.updateUser({password:p});if(error){msg('recoveryMessage',error.message);return}msg('recoveryMessage','✓ Kata sandi berhasil diperbarui.');await db.auth.signOut();setTimeout(()=>location.href='/',500)};
async function showApp(s){if(!s||appStarting)return;appStarting=true;el('recoveryScreen').hidden=true;el('authScreen').hidden=true;el('app').hidden=false;el('userEmail').textContent=s.user.email||'';try{await load()}catch(e){console.error(e);el('app').hidden=true;el('authScreen').hidden=false;msg('authMessage','Aplikasi gagal memuat data. Silakan coba refresh.')}finally{appStarting=false}}
async function start(){
  if(starting)return;starting=true;
  try{
    const hash=location.hash||'',expired=/error=access_denied|error_code=otp_expired|error_description=/i.test(hash);
    if(expired){await db.auth.signOut();el('recoveryScreen').hidden=true;el('app').hidden=true;el('authScreen').hidden=false;msg('authMessage','Link pemulihan sudah kedaluwarsa. Minta email reset baru.');history.replaceState(null,'',location.pathname);return}
    const recovery=window.__RINDIK_RECOVERY_ROUTE||location.pathname.replace(/\/$/,'').endsWith('/reset-password')||hash.includes('type=recovery')||hash.includes('update-password')||hash.includes('access_token=');
    if(recovery){el('authScreen').hidden=true;el('app').hidden=true;el('recoveryScreen').hidden=false;msg('recoveryMessage','Siap membuat kata sandi baru.')}
    const {data:{session}}=await db.auth.getSession();if(session&&!recovery)await showApp(session);
  }finally{starting=false}
}
db.auth.onAuthStateChange((event,session)=>{
  const recovery=window.__RINDIK_RECOVERY_ROUTE||location.pathname.replace(/\/$/,'').endsWith('/reset-password')||location.hash.includes('type=recovery')||location.hash.includes('access_token=');
  if(recovery){el('authScreen').hidden=true;el('app').hidden=true;el('recoveryScreen').hidden=false;if(event==='PASSWORD_RECOVERY'||event==='SIGNED_IN')msg('recoveryMessage','Siap membuat kata sandi baru.');return}
  if(event==='SIGNED_IN'&&session&&el('app').hidden)showApp(session);
});
el('logout').onclick=async()=>{await db.auth.signOut();location.href='/'};
window.addEventListener('load',start);
async function openInvoicePreview(id){
 const x=data.invoices.find(v=>String(v.id)===String(id));if(!x)return;
 const c=data.customers.find(v=>String(v.id)===String(x.customer_id)),o=data.orders.find(v=>String(v.id)===String(x.order_id)),group=o?data.orders.filter(v=>String(v.order_code||v.id)===String(o.order_code||o.id)):[o].filter(Boolean),company=data.companySettings||{},paid=Number(x.paid_amount||0),total=Number(x.total||0);
 const logo='https://app.rindikartshop.com/rindik-art-logo.svg';
 el('invoicePreview').innerHTML='<div class="invoice-paper"><img class="inv-watermark" src="'+logo+'"><div class="inv-head"><div class="inv-brand"><img src="'+logo+'"><div><h2>'+esc(company.company_name||'PT DUNIA KERAJINAN ROTAN LOMBOK')+'</h2><p>crafted with love and care</p><small>NATURAL · SUSTAINABLE · TIMELESS</small></div></div><div class="inv-contact">'+esc(company.company_address||'Jl. Pendem, Kec. Janapria, Lombok Tengah, Praya, Prov. Nusa Tenggara Barat, Indonesia 83554')+'<br>Telp / WA : '+esc(company.company_phone||'0878-5558-3831')+'</div></div><div class="inv-title">INVOICE</div><div class="inv-meta"><div><b>Kepada Yth. :</b><br>'+esc(c?.name||'Customer')+'<br>'+esc(c?.city||c?.country||'')+'</div><div>No. : <b>'+esc(x.invoice_no)+'</b><br>Tanggal : '+date(x.issue_date)+'</div></div><table class="inv-items"><tr><th>NO</th><th>NAMA BARANG</th><th>QTY</th><th>HARGA</th><th>TOTAL</th></tr>'+group.map((line,i)=>{const p=data.products.find(v=>String(v.sku)===String(line.sku));return '<tr><td>'+(i+1)+'</td><td>'+(p?.image_url?'<img class="inv-product-img" src="'+esc(p.image_url)+'"><br>':'')+'<b>'+esc(line.product_name||p?.name||'Produk')+'</b><br><small>'+esc(line.sku||'')+'</small></td><td>'+Number(line.quantity||1)+'</td><td>'+money(line.unit_price)+'</td><td>'+money(line.total_amount)+'</td></tr>'}).join('')+'</table><div class="inv-totals"><div><span>TOTAL</span><b>'+money(total)+'</b></div><div><span>DP / Dibayar</span><b>'+money(paid)+'</b></div><div class="inv-grand"><span>SISA PEMBAYARAN</span><b>'+money(Math.max(0,total-paid))+'</b></div></div><p style="margin-top:35px">Demikian disampaikan, terima kasih atas kepercayaan dan kerjasama kepada kami.</p><div class="inv-pay-sign"><div class="inv-bank"><b>Pembayaran melalui rekening:</b><p><b>'+esc(company.bank_name||'Bank Mandiri')+'</b><br>'+esc(company.bank_account||'1610009887634')+'<br>a.n. '+esc(company.bank_holder||'M. JALALUDIN')+'</p></div><div class="inv-sign">Hormat kami,<br><b>'+esc(company.company_name||'PT. Dunia Kerajinan Rotan Lombok')+'</b><br><br><img class="inv-stamp" src="'+logo+'"><br><b>M. Jalaludin</b><br>Direktur</div></div><div class="inv-footer"><b>Crafting a Better Tomorrow</b><br>INDONESIAN RATTAN FOR A BRIGHTER WORLD<br>WA '+esc(company.company_phone||'0878-5558-3831')+' · '+esc(company.company_email||'rindikartshop@gmail.com')+' · Instagram '+esc(company.instagram||'rindik_artshop')+' · '+esc(company.company_website||'www.rindikartshop.com')+'</div></div>';
 el('invoicePreviewModal').hidden=false;
 el('printInvoiceBtn').onclick=()=>{const w=window.open('','_blank');if(!w){alert('Izinkan pop-up untuk mencetak invoice.');return}w.document.write('<html><head><title>'+esc(x.invoice_no)+'</title><style>@page{size:A4;margin:0}body{margin:0}.invoice-paper{width:210mm;min-height:297mm;padding:12mm;box-sizing:border-box;font-family:Arial;color:#27231d}.inv-head{display:flex;justify-content:space-between;border-bottom:2px solid #4b3420;padding-bottom:10px}.inv-brand{display:flex;gap:12px;align-items:center}.inv-brand img{width:75px;height:75px}.inv-brand h2{margin:0;font:700 21px Georgia}.inv-brand p{margin:3px 0;color:#7b5c2c}.inv-contact{text-align:right;font-size:11px;max-width:250px}.inv-title{text-align:center;font:700 30px Georgia;margin:18px}.inv-meta{display:flex;justify-content:space-between;font-size:13px}.inv-items{width:100%;border-collapse:collapse;margin-top:16px}.inv-items th,.inv-items td{border:1px solid #333;padding:9px}.inv-items th{background:#eee6d4}.inv-product-img{width:70px;height:70px;object-fit:contain}.inv-totals{margin-left:auto;width:300px;margin-top:18px}.inv-totals div{display:flex;justify-content:space-between;padding:5px}.inv-grand{border-top:2px solid #4b3420;font-weight:bold}.inv-pay-sign{display:grid;grid-template-columns:1fr 1fr;gap:25px;margin-top:35px}.inv-bank{border:1px solid #b9aa91;padding:12px}.inv-sign{text-align:center}.inv-stamp{width:95px;height:95px}.inv-footer{margin-top:35px;border-top:1px solid #b9aa91;padding-top:10px;font-size:10px}</style></head><body>'+el('invoicePreview').innerHTML+'<script>setTimeout(()=>window.print(),300)</script></body></html>');w.document.close()};
}
function printInvoice(id){openInvoicePreview(id)}
el('closeInvoicePreview')?.addEventListener('click',()=>el('invoicePreviewModal').hidden=true);
el('closeInvoicePreview2')?.addEventListener('click',()=>el('invoicePreviewModal').hidden=true);

function calcFob(){
  const n=id=>Math.max(0,Number(el(id)?.value||0));
  const qty=Math.max(1,Math.floor(n('fobQty')||1));
  const productPrice=n('fobProduct');
  const productTotal=productPrice*qty;

  const pcsCarton=Math.max(1,Math.floor(n('fobPcsCarton')||1));
  const cartons=Math.ceil(qty/pcsCarton);
  const cartonCbm=(n('fobCartonLength')*n('fobCartonWidth')*n('fobCartonHeight'))/1000000;
  const totalCbm=cartonCbm*cartons;
  const grossWeight=(n('fobProductWeight')*qty)+(n('fobCartonWeight')*cartons);

  const costIds=['fobPacking','fobTrucking','fobHandling','fobForwarder','fobCustoms','fobPort','fobCoo','fobPhyto','fobFumigation','fobBank','fobDuty','fobOther'];
  const costs=costIds.reduce((sum,id)=>sum+n(id),0);
  const total=productTotal+costs;
  const costPerPiece=costs/qty;
  const perPiece=total/qty;
  const usdRate=Math.max(1,n('fobUsdRate')||1);
  const perPieceUsd=perPiece/usdRate;

  el('fobProductTotal')&&(el('fobProductTotal').textContent=money(productTotal));
  el('fobCostTotal')&&(el('fobCostTotal').textContent=money(costs));
  el('fobCostPerPiece')&&(el('fobCostPerPiece').textContent=money(costPerPiece));
  el('fobGrandTotal')&&(el('fobGrandTotal').textContent=money(total));
  el('fobPerPiece')&&(el('fobPerPiece').textContent=money(perPiece));
  el('fobPerPieceUsd')&&(el('fobPerPieceUsd').textContent='$ '+perPieceUsd.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}));
  el('fobCartons')&&(el('fobCartons').textContent=new Intl.NumberFormat('id-ID').format(cartons));
  el('fobTotalCbm')&&(el('fobTotalCbm').textContent=totalCbm.toLocaleString('id-ID',{minimumFractionDigits:3,maximumFractionDigits:4}));
  el('fobGrossWeight')&&(el('fobGrossWeight').textContent=grossWeight.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2})+' kg');
}
document.querySelectorAll('.fob-calculator input').forEach(i=>i.addEventListener('input',calcFob));
calcFob();