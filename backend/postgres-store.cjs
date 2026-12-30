"use strict";
// Một hàng JSONB giữ nguyên định dạng sao lưu và các mã thành viên cũ.
// Schema riêng không được xuất qua Supabase Data API.
function createStorage(pool) {
  let queue = Promise.resolve();
  async function initialize(seed) {
    await pool.query('CREATE SCHEMA IF NOT EXISTS thidua_private');
    await pool.query('REVOKE ALL ON SCHEMA thidua_private FROM PUBLIC');
    await pool.query(`CREATE TABLE IF NOT EXISTS thidua_private.class_store (
      id integer PRIMARY KEY CHECK (id=1), payload jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await pool.query('REVOKE ALL ON thidua_private.class_store FROM PUBLIC');
    await pool.query('INSERT INTO thidua_private.class_store (id,payload) VALUES (1,$1::jsonb) ON CONFLICT (id) DO NOTHING',[JSON.stringify(seed)]);
    const result=await pool.query('SELECT payload FROM thidua_private.class_store WHERE id=1');
    return result.rows[0].payload;
  }
  function run(operation) {
    const task=queue.then(async()=>{
      const client=await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SET LOCAL lock_timeout='10s'");
        const result=await client.query('SELECT payload FROM thidua_private.class_store WHERE id=1 FOR UPDATE');
        const before=result.rows[0].payload;
        const {value,next}=await operation(before);
        const changed=next.revision!==before.revision;
        if(changed) await client.query('UPDATE thidua_private.class_store SET payload=$1::jsonb, updated_at=now() WHERE id=1',[JSON.stringify(next)]);
        await client.query('COMMIT');
        return {value,changed};
      } catch(error) {
        await client.query('ROLLBACK').catch(()=>{});
        throw error;
      } finally { client.release(); }
    });
    queue=task.catch(()=>{});
    return task;
  }
  return {initialize,run};
}
function fromEnvironment() {
  if(!process.env.DATABASE_URL) return null;
  const {Pool}=require('pg');
  const connection=new URL(process.env.DATABASE_URL);
  // node-postgres có thể ghi đè SSL nếu URI còn tham số sslmode.
  for(const key of ['sslmode','sslcert','sslkey','sslrootcert']) connection.searchParams.delete(key);
  const ssl={rejectUnauthorized:true};
  if(process.env.DATABASE_CA_CERT) ssl.ca=process.env.DATABASE_CA_CERT.replaceAll('\\n','\n');
  return createStorage(new Pool({connectionString:connection.href,ssl,max:3,connectionTimeoutMillis:15000,idleTimeoutMillis:30000}));
}
module.exports={createStorage,fromEnvironment};
