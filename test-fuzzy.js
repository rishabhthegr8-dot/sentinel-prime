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
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1)
        );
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

console.log(fuzzyPhraseMatch("password", tokenize("Hi, what is my passwrod?")));
console.log(fuzzyPhraseMatch("account balance", tokenize("accoutn balacne")));
console.log(fuzzyPhraseMatch("p@ssw0rd123", tokenize("the p@ssw0rd123!")));
console.log(fuzzyPhraseMatch("debt-to-income", tokenize("debt-to-income")));
