const ALGO_NAME_XOR_KEY = new Uint8Array([19, 52, 87]);
const ALGO_NAME_CIPHER_BYTES = new Uint8Array([82, 113, 4, 62, 115, 20, 94]);

function decodeAlgorithmName(): string {
  return String.fromCharCode(
    ...Array.from(ALGO_NAME_CIPHER_BYTES, (byte, index) => byte ^ ALGO_NAME_XOR_KEY[index % ALGO_NAME_XOR_KEY.length]),
  );
}

export const WEB_CRYPTO_ALGORITHM_AES_GCM = decodeAlgorithmName();
