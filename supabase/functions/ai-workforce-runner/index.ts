import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { return ""; }
})();
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") || "";
// Cron authentication is read from Supabase Vault through a service-role-only RPC.
const CRON_SECRET_RPC = "get_ai_runtime_cron_secret";
const MODEL = Deno.env.get("AI_RUNTIME_MODEL") || "gpt-4o-mini";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-ai-runtime-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

function restHeaders() {
  const h: Record<string,string> = { apikey: SERVICE_KEY, "Content-Type": "application/json" };
  if (!SERVICE_KEY.startsWith("sb_secret_")) h.Authorization = "Bearer " + SERVICE_KEY;
  return h;
}

async function getCronSecret(): Promise<string> {
  const r = await fetch(PROJECT_URL + "/rest/v1/rpc/" + CRON_SECRET_RPC, {
    method: "POST",
    headers: restHeaders(),
    body: "{}"
  });
  if (!r.ok) throw new Error("Cron secret lookup failed: " + r.status);
  const value = await r.json();
  return typeof value === "string" ? value : "";
}

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(PROJECT_URL + "/rest/v1/" + path, {
    ...init,
    headers: { ...restHeaders(), ...(init.headers || {}) },
  });
  const txt = await r.text();
  if (!r.ok) throw new Error("Supabase REST " + r.status + ": " + txt.slice(0,700));
  return txt ? JSON.parse(txt) : null;
}

const agentObjectives: Record<string,string> = {
  "aruna-gm": "Buat executive brief: kondisi perusahaan, 3 prioritas, risiko mendesak, dan daftar tugas yang perlu ditugaskan. Jangan mengubah data.",
  "nara-admin": "Audit prospek dan CRM: lead yang perlu follow-up, data yang kurang, potensi duplikasi berdasarkan kode saja, dan draft follow-up tanpa mengirimnya.",
  "raka-sales": "Analisis peluang penjualan: prospek yang paling layak ditindaklanjuti, kebutuhan produk/qty, dan draft pesan follow-up. Jangan mengirim pesan.",
  "kirana-marketing": "Buat rencana konten promosi harian yang relevan dengan produk rotan/ketak: satu ide, caption draft, CTA, dan aset yang dibutuhkan.",
  "dara-finance": "Tinjau ringkasan penjualan, DP, status pembayaran, jatuh tempo dan biaya; tandai risiko cashflow dan rekomendasi. Jangan membuat pembayaran atau mengubah angka.",
  "bima-production": "Tinjau pekerjaan produksi, progres qty, deadline dan pesanan yang perlu diprioritaskan. Jangan mengubah status produksi.",
  "samudra-export": "Tinjau shipment, tujuan, Incoterm, CBM, nilai FOB dan kesiapan ekspor; buat checklist dokumen/risiko. Jangan mengubah shipment.",
  "tara-inventory": "Tinjau stok dibanding minimum, identifikasi SKU yang perlu replenishment dan buat saran pembelian. Jangan membuat PO pembelian."
};

async function getSnapshot() {
  const [leads, orders, customers, products, production, shipments, expenses] = await Promise.all([
    rest("chatbot_leads?select=lead_code,company_name,country,interest,quantity,stage,last_contact_at,created_at&order=created_at.desc&limit=40"),
    rest("orders?select=order_code,product_name,order_date,total_amount,status,sku,quantity,unit_price,dp_amount,payment_status,currency,due_date&order=created_at.desc&limit=40"),
    rest("customers?select=customer_code,country,customer_type,status,total_orders,total_order_value,last_order_date,next_follow_up&order=updated_at.desc&limit=40"),
    rest("products?select=sku,name,category,material,selling_price,stock,min_stock,active,export_readiness,moq_pcs,lead_time_days,fob_price_usd&order=updated_at.desc&limit=60"),
    rest("production_orders?select=production_code,qty_planned,qty_completed,start_date,due_date,status,artisan_payment_status,order_id,product_id&order=created_at.desc&limit=40"),
    rest("export_shipments?select=shipment_code,country,destination,shipment_date,incoterm,cbm,carton_count,piece_count,fob_total,currency,status&order=created_at.desc&limit=30"),
    rest("expenses?select=expense_date,category,amount,payment_method&order=expense_date.desc&limit=40"),
  ]);
  return { leads, orders, customers, products, production, shipments, expenses };
}

function datasetsFor(key: string, s: any) {
  switch (key) {
    case "aruna-gm": return { leads:s.leads, orders:s.orders, production:s.production, shipments:s.shipments, products:s.products, expenses:s.expenses };
    case "nara-admin": return { leads:s.leads, customers:s.customers };
    case "raka-sales": return { leads:s.leads, orders:s.orders };
    case "kirana-marketing": return { products:s.products };
    case "dara-finance": return { orders:s.orders, expenses:s.expenses, shipments:s.shipments };
    case "bima-production": return { production:s.production, orders:s.orders };
    case "samudra-export": return { shipments:s.shipments, products:s.products };
    case "tara-inventory": return { products:s.products, production:s.production };
    default: return {};
  }
}

async function createNightlyTasks() {
  const agents = await rest("ai_team_members?select=agent_key,name,role,department,mission,is_enabled,requires_human_approval&is_enabled=eq.true");
  const snapshot = await getSnapshot();
  const date = new Intl.DateTimeFormat("en-CA", { timeZone:"Asia/Makassar", year:"numeric", month:"2-digit", day:"2-digit" }).format(new Date());
  const rows = agents.map((a: any) => ({
    task_code: "nightly-" + date + "-" + a.agent_key,
    assigned_agent: a.agent_key,
    task_type: "nightly_review",
    title: "Review malam: " + a.name + " — " + date,
    input_payload: {
      objective: agentObjectives[a.agent_key] || a.mission,
      agent: { name:a.name, role:a.role, department:a.department, mission:a.mission },
      data: datasetsFor(a.agent_key, snapshot),
      instruction: "Analisis data aktual yang diberikan. Jangan mengarang data yang tidak tersedia. Berikan ringkasan, temuan berbasis data, rekomendasi berurutan, dan hal yang memerlukan persetujuan manusia. Jangan melakukan tindakan eksternal atau mengubah data bisnis."
    },
    status: "queued",
    priority: a.agent_key === "aruna-gm" ? 1 : 3,
    requires_human_approval: true
  }));
  await rest("ai_tasks?on_conflict=task_code", {
    method:"POST",
    headers: { Prefer:"resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify(rows)
  });
  return { enabled_agents: agents.length, task_codes: rows.map((r:any)=>r.task_code) };
}

async function runTask(task: any) {
  const agent = await rest("ai_team_members?select=name,role,department,mission,requires_human_approval&agent_key=eq." + encodeURIComponent(task.assigned_agent) + "&limit=1");
  if (!agent?.length) throw new Error("Agent not found or disabled");
  await rest("ai_tasks?id=eq." + task.id, {
    method:"PATCH",
    headers:{ Prefer:"return=minimal" },
    body:JSON.stringify({status:"in_progress",started_at:new Date().toISOString(),updated_at:new Date().toISOString()})
  });
  await rest("ai_team_members?agent_key=eq." + encodeURIComponent(task.assigned_agent), {
    method:"PATCH", headers:{Prefer:"return=minimal"},
    body:JSON.stringify({runtime_status:"running",updated_at:new Date().toISOString()})
  });
  try {
    const prompt = {
      agent: agent[0],
      task: { type:task.task_type, title:task.title, input:task.input_payload },
      output_format: {
        summary:"string",
        findings:["string"],
        recommendations:[{"priority":"high|medium|low","action":"string","reason":"string"}],
        draft:"string or null",
        data_gaps:["string"]
      }
    };
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method:"POST",
      headers:{"Authorization":"Bearer "+OPENAI_API_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({
        model:MODEL,
        temperature:0.2,
        response_format:{type:"json_object"},
        messages:[
          {role:"system",content:"You are a responsible AI staff member for PT Dunia Kerajinan Rotan Lombok / Rindik Artshop. Use only the provided business data, protect personal data, do not execute external actions, and clearly state uncertainty. All recommendations require owner review. Respond in Bahasa Indonesia as a JSON object."},
          {role:"user",content:JSON.stringify(prompt)}
        ]
      })
    });
    const body = await r.json();
    if (!r.ok) throw new Error("OpenAI API " + r.status + ": " + JSON.stringify(body).slice(0,500));
    const content = body.choices?.[0]?.message?.content || "{}";
    let parsed: any;
    try { parsed = JSON.parse(content); } catch { parsed = { summary:content }; }
    await rest("ai_tasks?id=eq." + task.id, {
      method:"PATCH", headers:{Prefer:"return=minimal"},
      body:JSON.stringify({
        output_payload:{...parsed, model:MODEL, generated_at:new Date().toISOString()},
        status:"awaiting_approval",
        completed_at:new Date().toISOString(),
        updated_at:new Date().toISOString(),
        error_message:null
      })
    });
    await rest("ai_team_members?agent_key=eq." + encodeURIComponent(task.assigned_agent), {
      method:"PATCH", headers:{Prefer:"return=minimal"},
      body:JSON.stringify({runtime_status:"connected",updated_at:new Date().toISOString()})
    });
    return {id:task.id,agent:task.assigned_agent,status:"awaiting_approval"};
  } catch (e) {
    await rest("ai_tasks?id=eq." + task.id, {
      method:"PATCH",headers:{Prefer:"return=minimal"},
      body:JSON.stringify({status:"failed",error_message:String(e).slice(0,1000),updated_at:new Date().toISOString()})
    });
    await rest("ai_team_members?agent_key=eq." + encodeURIComponent(task.assigned_agent), {
      method:"PATCH",headers:{Prefer:"return=minimal"},
      body:JSON.stringify({runtime_status:"error",updated_at:new Date().toISOString()})
    });
    return {id:task.id,agent:task.assigned_agent,status:"failed",error:String(e).slice(0,300)};
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (req.method !== "POST") return response({error:"POST required"},405);
  const missingSecrets = [!PROJECT_URL ? "SUPABASE_URL" : null, !SERVICE_KEY ? "SUPABASE_SERVICE_ROLE_KEY" : null, !OPENAI_API_KEY ? "OPENAI_API_KEY" : null].filter(Boolean);
  if (missingSecrets.length) return response({error:"Runtime secrets missing", missing:missingSecrets},503);
  let expectedCronSecret = "";
  try { expectedCronSecret = await getCronSecret(); } catch { return response({error:"Cron secret lookup failed"},503); }
  if (!expectedCronSecret || req.headers.get("x-ai-runtime-secret") !== expectedCronSecret) return response({error:"Unauthorized"},401);
  try {
    const body = await req.json().catch(()=>({}));
    let nightly: any = null;
    if (body.action === "nightly") nightly = await createNightlyTasks();
    const pending = await rest("ai_tasks?select=id,assigned_agent,task_type,title,input_payload&status=eq.queued&order=priority.asc,created_at.asc&limit=8");
    const results = [];
    for (const task of pending) results.push(await runTask(task));
    return response({ok:true,nightly,processed:results.length,results});
  } catch (e) {
    return response({error:String(e).slice(0,1000)},500);
  }
});
