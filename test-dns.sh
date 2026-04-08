#!/bin/bash
echo "=== DNS Resolution Test ==="
echo "Testing: bmxyiewowakhfqeuupts.supabase.co"

getent hosts bmxyiewowakhfqeuupts.supabase.co 2>&1
RESULT=$?
echo "getent exit code: $RESULT"

echo ""
echo "=== Testing curl with explicit DNS ==="
curl -sv --connect-timeout 5 --resolve 'bmxyiewowakhfqeuupts.supabase.co:443:' https://bmxyiewowakhfqeuupts.supabase.co/rest/v1/ 2>&1 | tail -5

echo ""
echo "=== Testing with Node.js DNS ==="
node -e "
const dns = require('dns');
dns.resolve('bmxyiewowakhfqeuupts.supabase.co', (err, addresses) => {
  if (err) console.log('Node DNS error:', err.message, err.code);
  else console.log('Node DNS resolved:', addresses);
});
"

echo ""
echo "=== Checking if Supabase project is paused ==="
curl -s --connect-timeout 10 "https://bmxyiewowakhfqeuupts.supabase.co" 2>&1 | head -5
echo ""
echo "Exit: $?"
