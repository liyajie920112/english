#!/usr/bin/env bash

set -euo pipefail

BOOK_ID="${BOOK_ID:-1212001301245}"
START_PAGE="${START_PAGE:-6}"
END_PAGE="${END_PAGE:-83}"
OUTPUT_DIR="${OUTPUT_DIR:-./tmp/pep-${BOOK_ID}}"
QUERY_SUFFIX="${QUERY_SUFFIX:-250830225943}"

# 如果站点 cookie 过期，更新这里的值即可。
COOKIE_HEADER="${COOKIE_HEADER:-Hm_lvt_505934b537b966bd0bc99ecac4714092=1773509111; HMACCOUNT=82AF7F324D66CA5B; YWBD_COUNT_U=227237158-36252e89d25e41dd819e43f11ff97eae; YWBD_COUNT_G=227237158-89dd37d0818c4bde8cf7634006940a9d; Hm_lpvt_505934b537b966bd0bc99ecac4714092=1773509168; acw_tc=77a7b81817736411205653896e1afecd7cb7f071341497a9e283e4d6da; cdn_sec_tc=77a7b81817736411205653896e1afecd7cb7f071341497a9e283e4d6da}"
REFERER_HEADER="${REFERER_HEADER:-https://book.pep.com.cn/${BOOK_ID}/}"
USER_AGENT_HEADER="${USER_AGENT_HEADER:-Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36}"

usage() {
  cat <<EOF
用法:
  $(basename "$0") [--book-id ID] [--start N] [--end N] [--out DIR] [--query SUFFIX]

示例:
  $(basename "$0") --start 6 --end 83 --out ./tmp/pep-book

可覆盖的环境变量:
  BOOK_ID
  START_PAGE
  END_PAGE
  OUTPUT_DIR
  QUERY_SUFFIX
  COOKIE_HEADER
  REFERER_HEADER
  USER_AGENT_HEADER
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --book-id)
      BOOK_ID="$2"
      shift 2
      ;;
    --start)
      START_PAGE="$2"
      shift 2
      ;;
    --end)
      END_PAGE="$2"
      shift 2
      ;;
    --out)
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --query)
      QUERY_SUFFIX="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知参数: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if ! command -v curl >/dev/null 2>&1; then
  echo "未找到 curl，请先安装 curl。" >&2
  exit 1
fi

if [[ ! "$START_PAGE" =~ ^[0-9]+$ ]] || [[ ! "$END_PAGE" =~ ^[0-9]+$ ]]; then
  echo "页码必须为整数。" >&2
  exit 1
fi

if (( START_PAGE > END_PAGE )); then
  echo "开始页不能大于结束页。" >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIR"
FAILED_LOG="$OUTPUT_DIR/failed-pages.txt"
: > "$FAILED_LOG"

echo "开始下载教材图片..."
echo "BOOK_ID=$BOOK_ID"
echo "PAGES=$START_PAGE-$END_PAGE"
echo "OUTPUT_DIR=$OUTPUT_DIR"

for ((page=START_PAGE; page<=END_PAGE; page++)); do
  url="https://book.pep.com.cn/${BOOK_ID}/files/mobile/${page}.jpg?${QUERY_SUFFIX}"
  output_file="${OUTPUT_DIR}/${page}.jpg"

  echo "下载第 ${page} 页 -> ${output_file}"

  if ! curl -fL --retry 3 --retry-delay 1 \
    -H "Referer: ${REFERER_HEADER}" \
    -H "User-Agent: ${USER_AGENT_HEADER}" \
    -H "Accept: image/avif,image/webp,image/apng,image/*,*/*;q=0.8" \
    -H "Accept-Language: en,zh-CN;q=0.9,zh;q=0.8" \
    -H "Cookie: ${COOKIE_HEADER}" \
    -o "$output_file" \
    "$url"; then
    echo "${page}" >> "$FAILED_LOG"
    rm -f "$output_file"
    echo "第 ${page} 页下载失败" >&2
  fi
done

if [[ -s "$FAILED_LOG" ]]; then
  echo
  echo "以下页下载失败，请检查 cookie / referer 后重试："
  cat "$FAILED_LOG"
  exit 2
fi

rm -f "$FAILED_LOG"
echo
echo "下载完成。图片已保存到: $OUTPUT_DIR"
