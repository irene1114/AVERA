"""AVERA 本機啟動器（選用）

直接雙擊 index.html 就能使用 AVERA；
若瀏覽器對本機檔案有限制，可改用此腳本以本機伺服器開啟：

    python run.py          # 預設 http://localhost:8000
    python run.py 8080     # 指定連接埠
"""
import http.server
import os
import socketserver
import sys
import threading
import webbrowser

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
        url = f"http://localhost:{PORT}/index.html"
        print(f"AVERA 已啟動：{url}")
        print("關閉此視窗或按 Ctrl+C 即可停止。")
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n已停止。")


if __name__ == "__main__":
    main()
