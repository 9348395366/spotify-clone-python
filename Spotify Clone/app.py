from flask import Flask, render_template, jsonify, request, send_from_directory, redirect, url_for, session, flash
import os
import json
from werkzeug.security import generate_password_hash, check_password_hash
try:
    import requests
except Exception:
    requests = None
from flask import jsonify

app = Flask(__name__)
app.secret_key = os.environ.get('FLASK_SECRET', 'dev-secret-change-me')

MUSIC_DATA = [
    {
        "id": 1,
        "title": "Song One",
        "artist": "Artist One",
        "album": "Album One",
        "duration": 213,
        "cover": "./assets/card1img.jpeg",
        "audio": "./music/song1.mp3"
    },
    {
        "id": 2,
        "title": "Song Two",
        "artist": "Artist Two",
        "album": "Album Two",
        "duration": 198,
        "cover": "./assets/card2img.jpeg",
        "audio": "./music/song2.mp3"
    },
    {
        "id": 3,
        "title": "Song Three",
        "artist": "Artist Three",
        "album": "Album Three",
        "duration": 245,
        "cover": "./assets/card3img.jpeg",
        "audio": "./music/song3.mp3"
    },
    {
        "id": 4,
        "title": "Song Four",
        "artist": "Artist Four",
        "album": "Album Four",
        "duration": 187,
        "cover": "./assets/card4img.jpeg",
        "audio": "./music/song4.mp3"
    },
    {
        "id": 5,
        "title": "Song Five",
        "artist": "Artist Five",
        "album": "Album Five",
        "duration": 223,
        "cover": "./assets/card5img.jpeg",
        "audio": "./music/song5.mp3"
    }
]

PLAYLISTS = {
    "recently_played": [1, 2],
    "trending": [2, 3, 4, 5],
    "featured": [1, 5, 3]
}

USERS_FILE = 'users.json'

def load_users():
    if not os.path.exists(USERS_FILE):
        return {}
    try:
        with open(USERS_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}

def save_users(users):
    with open(USERS_FILE, 'w', encoding='utf-8') as f:
        json.dump(users, f, indent=2)

# Ensure demo user exists
def ensure_demo_user():
    users = load_users()
    if 'id-DEMO' not in users:
        users['id-DEMO'] = {
            'username': 'id-DEMO',
            'password': generate_password_hash('-demo')
        }
        save_users(users)

FAV_FILE = 'favorites.json'

def load_favorites():
    if not os.path.exists(FAV_FILE):
        return {}
    try:
        with open(FAV_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}

def save_favorites(data):
    with open(FAV_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2)

@app.route('/favorite', methods=['POST'])
def favorite():
    data = request.get_json() or {}
    song_id = data.get('song_id')
    if song_id is None:
        return jsonify({'error': 'song_id required'}), 400

    username = session.get('user', {}).get('username')
    if username:
        users = load_users()
        u = users.get(username)
        if u is None:
            return jsonify({'error': 'user not found'}), 404
        favs = set(u.get('favorites', []))
        if song_id in favs:
            favs.remove(song_id)
            action = 'removed'
        else:
            favs.add(song_id)
            action = 'added'
        u['favorites'] = list(favs)
        users[username] = u
        save_users(users)
        return jsonify({'ok': True, 'action': action, 'favorites': u['favorites']})

    # guest fallback: store under 'guest' key in favorites.json
    favs_all = load_favorites()
    guest = favs_all.get('guest', [])
    guest_set = set(guest)
    if song_id in guest_set:
        guest_set.remove(song_id)
        action = 'removed'
    else:
        guest_set.add(song_id)
        action = 'added'
    favs_all['guest'] = list(guest_set)
    save_favorites(favs_all)
    return jsonify({'ok': True, 'action': action, 'favorites': favs_all['guest']})

@app.route('/favorites')
def get_favorites():
    username = session.get('user', {}).get('username')
    if username:
        users = load_users()
        u = users.get(username, {})
        return jsonify(u.get('favorites', []))
    favs_all = load_favorites()
    return jsonify(favs_all.get('guest', []))


@app.route('/')
def index():
    # If you want to protect the index page, uncomment the block below.
    # if 'user' not in session:
    #     return redirect(url_for('login'))
    user_session = session.get('user')
    user_info = None
    if user_session:
        users = load_users()
        u = users.get(user_session.get('username'))
        if u:
            # copy allowed fields (omit password)
            user_info = {
                'username': u.get('username'),
                'avatar': u.get('avatar'),
                'mobile': u.get('mobile'),
                'mobile_verified': u.get('mobile_verified', False)
            }
    return render_template('index.html', user=user_info)


@app.route('/verify_mobile', methods=['POST'])
def verify_mobile():
    # Demo verification: mark the logged-in user's mobile as verified.
    if 'user' not in session:
        return jsonify({'error': 'Authentication required'}), 401
    data = request.get_json() or {}
    mobile = data.get('mobile')
    if not mobile:
        return jsonify({'error': 'Mobile number required'}), 400
    users = load_users()
    username = session['user']['username']
    if username not in users:
        return jsonify({'error': 'User not found'}), 404
    users[username]['mobile'] = mobile
    users[username]['mobile_verified'] = True
    save_users(users)
    return jsonify({'ok': True, 'mobile': mobile, 'mobile_verified': True})


@app.route('/ai_query', methods=['POST'])
def ai_query():
    """Accepts JSON {query: string} and forwards to configured AI endpoint or returns a mock reply.

    Environment variables supported:
    - AI_FORWARD_URL : (optional) full URL to forward the query to (e.g., Gemini or other LLM endpoint)
    - AI_API_KEY : (optional) API key to include as Bearer token when forwarding

    If AI_FORWARD_URL isn't set, this endpoint returns a simple mock reply based on MUSIC_DATA.
    """
    data = request.get_json() or {}
    query = data.get('query', '').strip()
    if not query:
        return jsonify({'error': 'Empty query'}), 400

    forward_url = os.environ.get('AI_FORWARD_URL') or os.environ.get('GEMINI_API_URL')
    api_key = os.environ.get('AI_API_KEY') or os.environ.get('GEMINI_API_KEY')

    # If configured, forward the query to the external AI endpoint
    if forward_url:
        if not requests:
            return jsonify({'error': 'Server not configured to forward requests: requests library not installed.'}), 500
        try:
            headers = {'Content-Type': 'application/json'}
            if api_key:
                headers['Authorization'] = f'Bearer {api_key}'
            # We don't assume a specific provider payload; send a simple wrapper that the user can adapt.
            payload = {'prompt': query, 'context': 'music assistant'}
            resp = requests.post(forward_url, json=payload, headers=headers, timeout=15)
            try:
                return jsonify(resp.json()), resp.status_code
            except ValueError:
                return (resp.text, resp.status_code, {'Content-Type': 'text/plain'})
        except Exception as e:
            return jsonify({'error': 'Forwarding failed', 'details': str(e)}), 502

    # Fallback: produce a simple mock reply using local MUSIC_DATA
    lower = query.lower()
    matches = []
    for s in MUSIC_DATA:
        if lower in s['title'].lower() or lower in s['artist'].lower() or lower in s.get('album', '').lower():
            matches.append({'title': s['title'], 'artist': s['artist'], 'audio': s['audio']})

    if 'play' in lower and matches:
        # If user asked to play, suggest the first match
        ans = f"I found '{matches[0]['title']}' by {matches[0]['artist']}. Say 'play it' or click the card to start playback."
    elif matches:
        titles = ', '.join([m['title'] for m in matches[:3]])
        ans = f"I found these tracks that match: {titles}."
    else:
        ans = "I couldn't find an exact match locally. Ask me to play a genre, artist, or ask me anything about music."

    return jsonify({'answer': ans})

@app.route('/api/songs')
def get_songs():
    return jsonify(MUSIC_DATA)

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        users = load_users()
        user = users.get(username)
        if user and check_password_hash(user.get('password', ''), password):
            session['user'] = {'username': username}
            flash('Logged in successfully', 'success')
            return redirect(url_for('index'))
        flash('Invalid username or password', 'error')
    return render_template('login.html')

@app.route('/register', methods=['GET', 'POST'])
def register():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        if not username or not password:
            flash('Please provide both username and password', 'error')
            return render_template('register.html')
        users = load_users()
        if username in users:
            flash('Username already exists', 'error')
            return render_template('register.html')
        users[username] = {
            'username': username,
            'password': generate_password_hash(password)
        }
        save_users(users)
        flash('Registration successful. You can now log in.', 'success')
        return redirect(url_for('login'))
    return render_template('register.html')

@app.route('/logout')
def logout():
    session.pop('user', None)
    flash('You have been logged out', 'info')
    return redirect(url_for('index'))

@app.route('/api/song/<int:song_id>')
def get_song(song_id):
    song = next((s for s in MUSIC_DATA if s['id'] == song_id), None)
    if song:
        return jsonify(song)
    return jsonify({"error": "Song not found"}), 404

@app.route('/api/playlist/<playlist_name>')
def get_playlist(playlist_name):
    if playlist_name in PLAYLISTS:
        song_ids = PLAYLISTS[playlist_name]
        songs = [s for s in MUSIC_DATA if s['id'] in song_ids]
        return jsonify(songs)
    return jsonify({"error": "Playlist not found"}), 404

@app.route('/assets/<path:filename>')
def serve_assets(filename):
    return send_from_directory('assets', filename)

@app.route('/music/<path:filename>')
def serve_music(filename):
    return send_from_directory('music', filename)

if __name__ == '__main__':
    # Create directories if they don't exist
    os.makedirs('assets', exist_ok=True)
    os.makedirs('music', exist_ok=True)
    os.makedirs('templates', exist_ok=True)
    os.makedirs('static', exist_ok=True)
    # ensure demo user exists before starting
    ensure_demo_user()
    app.run(debug=True, host='0.0.0.0', port=5000)