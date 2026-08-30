function getLevenshteinDistance(a, b) {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      let cost = b.charAt(i - 1) === a.charAt(j - 1) ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j - 1] + cost, // substitution
        matrix[i][j - 1] + 1, // insertion
        matrix[i - 1][j] + 1  // deletion
      );
      // transposition
      if (i > 1 && j > 1 && b.charAt(i - 1) === a.charAt(j - 2) && b.charAt(i - 2) === a.charAt(j - 1)) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + cost);
      }
    }
  }
  return matrix[b.length][a.length];
}

function tokenize(str) {
  return str.toLowerCase().split(/\s+/).map(t => t.replace(/^[^\w@]+|[^\w@]+$/g, '')).filter(Boolean);
}

function fuzzyPhraseMatch(phrase, queryTokens) {
  const phraseTokens = tokenize(phrase);
  if (phraseTokens.length === 0) return false;
  if (queryTokens.length < phraseTokens.length) return false;

  for (let i = 0; i <= queryTokens.length - phraseTokens.length; i++) {
    let match = true;
    for (let j = 0; j < phraseTokens.length; j++) {
      const pToken = phraseTokens[j];
      const qToken = queryTokens[i + j];
      const maxEdits = pToken.length <= 4 ? 0 : (pToken.length <= 7 ? 1 : 2);
      
      if (Math.abs(qToken.length - pToken.length) > maxEdits || 
          getLevenshteinDistance(pToken, qToken) > maxEdits) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

console.log(fuzzyPhraseMatch("account balance", tokenize("accoutn balacne")));
