import axios from 'axios';
async function run() {
  try {
    const res = await axios.post('http://localhost:3003/api/query', {
      query: 'social security 123 45 6789',
      use_case_id: 'hr_copilot'
    });
    console.log(JSON.stringify(res.data.decision, null, 2));
  } catch (err: any) {
    console.error(err.response?.data || err.message);
  }
}
run();
