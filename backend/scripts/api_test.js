/**
 * Automated API smoke test — requires backend running on PORT (default 3001).
 * Run: node scripts/api_test.js
 */
const PORT = process.env.PORT || 3001;
const BASE = `http://localhost:${PORT}`;

let passed = 0;
let failed = 0;

async function req(method, path, body) {
  const opts = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body) opts.body = JSON.stringify(body);
  const resp = await fetch(`${BASE}${path}`, opts);
  const data = await resp.json().catch(() => ({}));
  return { status: resp.status, data };
}

function check(label, condition, info = "") {
  if (condition) {
    console.log(`  ✅  ${label}`);
    passed++;
  } else {
    console.error(`  ❌  ${label}${info ? " — " + info : ""}`);
    failed++;
  }
}

async function run() {
  console.log(`\n🔎  Academic Assistant API smoke test → ${BASE}\n`);

  // Health
  console.log("── Health ──");
  const health = await req("GET", "/api/health");
  check("GET /api/health → 200", health.status === 200);
  check("status = ok", health.data?.status === "ok");

  // Publish
  console.log("\n── Publish announcement ──");
  const pub = await req("POST", "/api/announcement", {
    content: "Test annonce", category: "exam", targetGroup: "MF1", senderIndex: 1,
  });
  check("POST /api/announcement → 200", pub.status === 200, JSON.stringify(pub.data));
  check("txHash présent", !!pub.data?.txHash);
  
  // Get the announcement ID by listing and finding the last one
  const listBeforeAck = await req("GET", "/api/announcements");
  const announcementId = listBeforeAck.data?.items?.length || 1;
  console.log(`  ℹ️   Using announcement ID: ${announcementId}`);

  // Publish — validation
  console.log("\n── Validation publish ──");
  const pubMissing = await req("POST", "/api/announcement", { content: "ok" });
  check("missing fields → 400", pubMissing.status === 400);

  const pubTooLong = await req("POST", "/api/announcement", {
    content: "This string is too long for bytes32 field limit",
    category: "exam", targetGroup: "MF1",
  });
  check("content > 32 bytes → 400", pubTooLong.status === 400);

  // List
  console.log("\n── List announcements ──");
  const list = await req("GET", "/api/announcements");
  check("GET /api/announcements → 200", list.status === 200);
  check("items est un tableau", Array.isArray(list.data?.items));

  const listFiltered = await req("GET", "/api/announcements?group=MF1");
  check("filtre group=MF1 → 200", listFiltered.status === 200);

  // Acknowledge
  console.log("\n── Acknowledge ──");
  const ack = await req("POST", `/api/acknowledge/${announcementId}`, { senderIndex: 2 });
  check("POST /api/acknowledge/:id → 200", ack.status === 200, JSON.stringify(ack.data));
  check("txHash présent", !!ack.data?.txHash);

  const ackBadId = await req("POST", "/api/acknowledge/0", {});
  check("id=0 → 400", ackBadId.status === 400);

  // Verify
  console.log("\n── Verify ──");
  const verify = await req("GET", `/api/verify/${announcementId}?content=Test%20annonce`);
  check("GET /api/verify/:id → 200", verify.status === 200);
  check("verified = true (contenu correct)", verify.data?.verified === true);

  const verifyWrong = await req("GET", `/api/verify/${announcementId}?content=wrong`);
  check("verified = false (contenu incorrect)", verifyWrong.data?.verified === false);

  const verifyMissing = await req("GET", `/api/verify/${announcementId}`);
  check("content manquant → 400", verifyMissing.status === 400);

  // Summary
  console.log(`\n${"─".repeat(40)}`);
  console.log(`Résultats : ${passed} ✅  ${failed} ❌  (total: ${passed + failed})`);
  if (failed > 0) { console.error("\nCertains tests ont échoué."); process.exit(1); }
  else { console.log("\nTous les tests sont passés ! 🎉"); }
}

run().catch((err) => {
  console.error("Erreur fatale:", err.message);
  console.error("→ Assurez-vous que le backend est démarré sur le port", PORT);
  process.exit(1);
});
