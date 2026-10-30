const value = process.env.DATABASE_URL;

if (!value) {
  console.log('DATABASE_URL: TIDAK TERDETEKSI');
  process.exit(1);
}

try {
  const url = new URL(value);
  const database = decodeURIComponent(url.pathname.slice(1));
  const username = decodeURIComponent(url.username);

  console.log('DATABASE_URL: TERDETEKSI');
  console.log('Database sesuai staging:', database === 'bunalaun_staging' ? 'YA' : 'TIDAK');
  console.log('User sesuai staging:', username === 'bunalaun_stage' ? 'YA' : 'TIDAK');

  if (database !== 'bunalaun_staging' || username !== 'bunalaun_stage') {
    process.exitCode = 1;
  }
} catch {
  console.log('DATABASE_URL: FORMAT TIDAK VALID');
  process.exitCode = 1;
}
