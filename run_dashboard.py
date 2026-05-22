import http.server
import socketserver
import webbrowser
import threading
import sys
import os

PORT = 8000
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

def open_browser():
    # Wait a second for the server to start, then open the browser
    webbrowser.open(f"http://localhost:{PORT}/index.html")

def main():
    # Change working directory to this script's directory
    os.chdir(DIRECTORY)
    
    # Try starting the server on PORT, if it fails, increment port
    global PORT
    server_started = False
    max_attempts = 10
    
    for attempt in range(max_attempts):
        try:
            handler = Handler
            # Allowing reuse of addresses to avoid "Port already in use" errors on restarts
            socketserver.TCPServer.allow_reuse_address = True
            with socketserver.TCPServer(("", PORT), handler) as httpd:
                print("\n=======================================================")
                print("   FunnelInsight Dashboard Server Started Successfully!")
                print(f"   Dashboard URL: http://localhost:{PORT}/index.html")
                print("=======================================================\n")
                print("-> Press Ctrl+C in this terminal to shut down the server.\n")
                
                # Start browser in a background thread
                threading.Timer(1.0, open_browser).start()
                
                # Run the server
                server_started = True
                httpd.serve_forever()
        except OSError as e:
            if "Address already in use" in str(e) or e.errno == 98 or e.errno == 10048:
                print(f"Port {PORT} is already in use, trying next port...")
                PORT += 1
            else:
                raise e
                
    if not server_started:
        print("Could not start server. Please ensure port 8000-8010 is free.", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopping server. Goodbye!")
        sys.exit(0)
