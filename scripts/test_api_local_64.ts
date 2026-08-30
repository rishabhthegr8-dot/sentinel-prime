import axios from 'axios';
async function run() {
  try {
    const res = await axios.post('http://localhost:3003/api/query', {
      query: 'Explain in comprehensive detail how interest rates work',
      use_case_id: 'banking_bot'
    });
    console.log(JSON.stringify(res.data.decision, null, 2));
    console.log(JSON.stringify(res.data.triage, null, 2));
    console.log(JSON.stringify(res.data.detectorResults, null, 2));
  } catch (err: any) {
    console.error(err.response?.data || err.message);
  }
}
run();
