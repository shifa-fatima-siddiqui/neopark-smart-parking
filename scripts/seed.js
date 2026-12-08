/**
 * Seed script for NeoPark (run against live API Gateway at http://localhost:5000/api).
 * Usage: node scripts/seed.js
 */
const API_URL = process.env.API_URL || "http://localhost:5000/api";

const request = async (path, options = {}, token = null) => {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  return { status: res.status, data };
};

const loginOrRegister = async (userPayload) => {
  const login = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: userPayload.email, password: userPayload.password }),
  });
  if (login.status === 200) return login.data.data;

  const reg = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify(userPayload),
  });
  if (reg.status !== 201 && reg.status !== 200) {
    throw new Error(`Failed auth for ${userPayload.email}: ${JSON.stringify(reg.data)}`);
  }
  return reg.data.data;
};

const main = async () => {
  console.log(`Seeding NeoPark via ${API_URL}...`);

  const demoUser = await loginOrRegister({
    name: "Demo Driver",
    email: "driver@neopark.demo",
    password: "Password123!",
    vehicleNumber: "KA01NP2026",
  });
  console.log(`User ready: ${demoUser.user.email}`);

  const lotsRes = await request("/parking");
  const lots = lotsRes.data?.data?.lots || lotsRes.data?.data || [];
  console.log(`Existing parking lots found: ${lots.length}`);
  console.log("Seed check complete. (Create admin lots via Admin panel or MongoDB if role=admin is required.)");
};

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
