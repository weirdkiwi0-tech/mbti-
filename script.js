/**
 * AI 뮤직 추천 앱 동작 스크립트
 * 화면 전환, 데이터 저장(localStorage), 유튜브 링크 연결 등의 로직을 담당합니다.
 */

// ==========================================================================
// 1. 상태 및 데이터 관리
// ==========================================================================

// 앱에서 사용할 사용자 데이터 객체
let userData = {
    name: "",
    mbti: "",
    artist: "", // 좋아하는 아티스트
    tastes: [], // 여러 개 선택 가능하도록 배열 사용
    musicApp: "youtube", // 선택한 음악 앱
    theme: "theme-dark", // 기본 테마
    history: [], // 청취 기록
    savedSongs: [], // 저장한 노래
    playlists: {}, // 플레이리스트 (키: 플레이리스트 이름, 값: 곡 배열)
    lastMoodCheckDate: "", // 마지막으로 기분을 체크한 날짜
    dailyMood: "" // 오늘의 기분
};

// Gemini API 키 (주의: 실제 서비스 배포 시 프론트엔드에 노출하면 안 됩니다!)
const GEMINI_API_KEY = "AIzaSyAhmBHth3JyZItfENheECokBIgRPzYmuuk";

// AI가 추천해준 결과를 임시 저장하는 변수 (화면 이동 시 매번 API를 호출하지 않기 위함)
let aiResultCache = null;


// ==========================================================================
// 2. 초기화 (앱 시작 시 실행)
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
    // 1. 취향 선택 버튼 이벤트 연결
    setupTasteButtons();
    
    // 2. 테마 선택 버튼 이벤트 연결
    setupThemeButtons();
    
    // 3. 음악 앱 선택 버튼 이벤트 연결
    setupMusicAppButtons();
    
    // 4. 설정 및 보관함 탭 버튼 연결
    setupTabs();

    // 5. 검색창 기능 연결
    setupSearch();

    // 6. 기분 선택 버튼 이벤트 연결
    setupMoodButtons();

    // 7. 저장된 데이터 확인 후 화면 분기처리
    checkSavedData();
});

function checkSavedData() {
    const savedData = localStorage.getItem('musicAppUserData');
    if (savedData) {
        // 저장된 데이터가 있으면 불러오기
        userData = JSON.parse(savedData);
        
        // 데이터 구조 호환성 유지
        if (!userData.history) userData.history = [];
        if (!userData.savedSongs) userData.savedSongs = [];
        if (!userData.playlists) userData.playlists = {};

        applyTheme(userData.theme);
        
        // --- 매일 첫 접속 확인 로직 ---
        const today = new Date().toLocaleDateString();
        if (userData.lastMoodCheckDate !== today) {
            // 오늘 기분 체크를 아직 안 했다면 기분 체크 화면으로 이동
            showScreen('mood-check');
        } else {
            // 이미 했다면 홈 화면으로 바로 이동
            showScreen('home');
            updateHomeUI();
            updateSettingsUI();
            updateLibraryUI();
        }
    } else {
        // 데이터가 없으면 온보딩(설문조사) 화면 유지
        showScreen('onboarding');
    }
}


// ==========================================================================
// 3. 설문조사 (온보딩) 제어 로직
// ==========================================================================

function nextStep(stepNumber) {
    // 2단계로 넘어갈 때 1단계 데이터(이름, MBTI) 검증 및 임시 저장
    if (stepNumber === 2) {
        const nameInput = document.getElementById('user-name').value;
        const mbtiInput = document.getElementById('user-mbti').value;
        
        if (!nameInput || !mbtiInput) {
            alert('닉네임과 MBTI를 모두 입력해주세요!');
            return;
        }
        userData.name = nameInput;
        userData.mbti = mbtiInput;
    }

    // 모든 단계 숨기고 대상 단계만 표시
    document.querySelectorAll('.survey-step').forEach(step => step.classList.remove('active'));
    document.getElementById(`step-${stepNumber}`).classList.add('active');
}

function setupTasteButtons() {
    const tasteBtns = document.querySelectorAll('.taste-btn');
    tasteBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            // 버튼 토글 (선택/해제)
            this.classList.toggle('selected');
            
            const taste = this.getAttribute('data-taste');
            if (this.classList.contains('selected')) {
                userData.tastes.push(taste); // 배열에 추가
                // '기타'를 선택했을 때 직접 입력창 보여주기
                if (taste === 'other') {
                    document.getElementById('taste-other-input-group').classList.remove('hidden');
                }
            } else {
                userData.tastes = userData.tastes.filter(t => t !== taste); // 배열에서 제거
                // '기타' 선택을 해제했을 때 입력창 다시 숨기기
                if (taste === 'other') {
                    document.getElementById('taste-other-input-group').classList.add('hidden');
                    document.getElementById('taste-other-input').value = ''; // 입력값 초기화
                }
            }
        });
    });
}

function setupMusicAppButtons() {
    const appBtns = document.querySelectorAll('.music-app-btn');
    appBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            // 다른 버튼 선택 해제
            appBtns.forEach(b => b.classList.remove('selected'));
            // 현재 버튼 선택
            this.classList.add('selected');
            
            // 데이터에 저장
            userData.musicApp = this.getAttribute('data-app');
        });
    });
}

function setupThemeButtons() {
    const themeBtns = document.querySelectorAll('.theme-btn');
    themeBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            // 다른 버튼 선택 해제
            themeBtns.forEach(b => b.classList.remove('selected'));
            // 현재 버튼 선택
            this.classList.add('selected');
            
            // 테마 즉각 적용
            const theme = this.getAttribute('data-theme');
            userData.theme = theme;
            applyTheme(theme);
        });
    });
}

function finishOnboarding() {
    // '기타' 선택 시, 사용자가 텍스트를 입력했다면 그 텍스트를 취향 배열에 추가합니다.
    if (userData.tastes.includes('other')) {
        const otherInput = document.getElementById('taste-other-input').value.trim();
        if (otherInput !== '') {
            userData.tastes.push(`기타: ${otherInput}`);
        }
    }

    if (userData.tastes.length === 0) {
        alert('최소 1개 이상의 음악 취향을 선택해주세요!');
        return;
    }

    // 아티스트 정보 저장 (선택 사항)
    const artistInput = document.getElementById('user-artist').value.trim();
    userData.artist = artistInput;

    // 1. 데이터를 로컬 스토리지에 저장 (문자열로 변환하여 저장)
    localStorage.setItem('musicAppUserData', JSON.stringify(userData));
    
    // 2. 홈 화면 UI 업데이트
    updateHomeUI();
    updateSettingsUI();
    updateLibraryUI();

    // 3. 홈 화면으로 이동
    showScreen('home');
}


// ==========================================================================
// 4. 화면 및 UI 업데이트 로직
// ==========================================================================

function showScreen(screenId) {
    // 모든 주요 화면 숨기기
    document.querySelectorAll('.screen').forEach(screen => screen.classList.add('hidden'));
    
    // 특정 화면 보이기
    const targetScreen = document.getElementById(`${screenId}-section`);
    if(targetScreen) targetScreen.classList.remove('hidden');

    // 온보딩이 아닐 때만 네비게이션 바 보이기
    const topNav = document.getElementById('top-nav');
    const bottomNav = document.getElementById('bottom-nav');
    
    if (screenId === 'onboarding' || screenId === 'mood-check') {
        topNav.classList.add('hidden');
        bottomNav.classList.add('hidden');
    } else {
        topNav.classList.remove('hidden');
        bottomNav.classList.remove('hidden');
    }
}

function applyTheme(themeName) {
    // body 태그의 모든 테마 클래스를 지우고 새 테마 클래스 추가
    document.body.className = '';
    document.body.classList.add(themeName);
}

// 선택된 음악 앱으로 쿼리를 검색하는 함수
function openMusicApp(query) {
    const q = encodeURIComponent(query);
    let url = "";
    
    switch(userData.musicApp) {
        case "youtube":
            url = `https://www.youtube.com/results?search_query=${q}`;
            break;
        case "ytmusic":
            url = `https://music.youtube.com/search?q=${q}`;
            break;
        case "melon":
            url = `https://www.melon.com/search/total/index.htm?q=${q}`;
            break;
        case "spotify":
            url = `https://open.spotify.com/search/${q}`;
            break;
        case "apple":
            url = `https://music.apple.com/kr/search?term=${q}`;
            break;
        case "genie":
            url = `https://www.genie.co.kr/search/searchMain?query=${q}`;
            break;
        default:
            url = `https://www.youtube.com/results?search_query=${q}`;
    }
    
    window.open(url, '_blank');
}

// ==========================================================================
// AI 추천 로직 (API 사용을 중지하고 모의 데이터를 즉시 반환하도록 변경)
async function fetchAiRecommendations() {
    // 이미 가져온 추천 데이터가 있다면 재사용
    if (aiResultCache) return aiResultCache;

    // AI 분석 느낌을 주기 위해 1.5초 정도 대기합니다.
    await new Promise(resolve => setTimeout(resolve, 1500));

    // 사용자의 취향에 맞는 모의 데이터 생성
    const result = {
        heroSongs: [
            { title: "AI 추천: " + (userData.artist || "당신을 위한 곡"), artist: "AI Selection", query: userData.artist || "Pop music" },
            { title: "MBTI 맞춤 곡", artist: userData.mbti + " 스타일", query: userData.mbti + " music" },
            { title: "오늘의 발견", artist: "Discovery", query: "trending music" }
        ],
        playlists: [
            { title: "코딩할 때 듣기 좋은 Lo-Fi", artist: "Lofi Girl", query: "lofi hip hop" },
            { title: "운동할 때 텐션 올리기", artist: "Workout Mix", query: "workout music" },
            { title: "새벽 감성 터지는 발라드", artist: "Soulful", query: "korean ballad" },
            { title: "드라이브 필수 팝송", artist: "Driving Pop", query: "drive music" }
        ]
    };
    
    aiResultCache = result;
    return result;
}

async function updateHomeUI() {
    // 1. 이름 세팅
    const greetingEl = document.getElementById('user-greeting-name');
    if(greetingEl) greetingEl.textContent = userData.name;

    // --- AI 로딩 화면 표시 처리 ---
    document.getElementById('loading-spinner').classList.remove('hidden');
    document.getElementById('home-content').classList.add('hidden');

    // AI 데이터 가져오기 (시간이 걸리는 작업이므로 await를 씁니다)
    const aiData = await fetchAiRecommendations();

    // --- 로딩 완료: 화면 보이기 ---
    document.getElementById('loading-spinner').classList.add('hidden');
    document.getElementById('home-content').classList.remove('hidden');

    // 2. 메인 히어로 카드(MBTI 맞춤 곡) 세팅 - 여러 곡을 보여주도록 수정
    const heroContainer = document.getElementById('hero-songs-container');
    heroContainer.innerHTML = ''; // 초기화

    // AI가 만들어준 여러 곡(배열)을 화면에 그립니다
    aiData.heroSongs.forEach(song => {
        const card = document.createElement('div');
        card.className = 'hero-card';
        card.innerHTML = `
            <div class="hero-info">
                <h2>${song.title}</h2>
                <p>${song.artist}</p>
            </div>
        `;
        
        // 카드 클릭 시 선택한 음악 앱으로 검색 (새 창)
        card.onclick = () => {
            openMusicApp(song.query);
        };
        
        heroContainer.appendChild(card);
    });

    // 3. 하단 개인화 플레이리스트 렌더링
    const playlistContainer = document.getElementById('personalized-playlist');
    playlistContainer.innerHTML = ''; // 초기화

    // AI가 만들어준 플레이리스트 배열을 화면에 그려줍니다.
    aiData.playlists.forEach(item => {
        // 이모지 랜덤 선택
        const emojis = ['🎧', '🎵', '🔥', '✨', '💿', '🎸'];
        const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];

        const card = document.createElement('div');
        card.className = 'song-card';
        card.innerHTML = `
            <div class="song-cover">${randomEmoji}</div>
            <h4>${item.title}</h4>
            <p>${item.artist}</p>
        `;
        
        // 카드 클릭 시 선택한 음악 앱으로 이동
        card.onclick = () => {
            openMusicApp(item.query);
        };
        
        playlistContainer.appendChild(card);
    });

    // 4. 오늘의 기분 맞춤 플레이리스트 세팅
    updateMoodUI();
}

function updateMoodUI() {
    const moodTextEl = document.getElementById('mood-text');
    const moodPlaylistContainer = document.getElementById('mood-playlist');
    
    if (!moodTextEl || !moodPlaylistContainer) return;

    // 기분 텍스트 변환
    const moodMap = {
        "happy": "행복한",
        "sad": "슬픈",
        "energetic": "활기찬",
        "relaxed": "편안한",
        "gloomy": "우울한",
        "excited": "신나는"
    };

    moodTextEl.textContent = moodMap[userData.dailyMood] || "특별한";
    moodPlaylistContainer.innerHTML = '';

    // 기분별 추천 곡 데이터 (모의 데이터)
    const moodRecommendations = {
        "happy": [
            { title: "Happy", artist: "Pharrell Williams", query: "Pharrell Williams Happy" },
            { title: "Can't Stop the Feeling!", artist: "Justin Timberlake", query: "Justin Timberlake Can't Stop the Feeling" }
        ],
        "sad": [
            { title: "Someone Like You", artist: "Adele", query: "Adele Someone Like You" },
            { title: "헤어지자 말해요", artist: "박재정", query: "박재정 헤어지자 말해요" }
        ],
        "energetic": [
            { title: "Power", artist: "Kanye West", query: "Kanye West Power" },
            { title: "That That", artist: "PSY (feat. SUGA)", query: "PSY That That" }
        ],
        "relaxed": [
            { title: "Weightless", artist: "Marconi Union", query: "Marconi Union Weightless" },
            { title: "오후의 산책", artist: "Jazz Piano", query: "calm jazz piano" }
        ],
        "gloomy": [
            { title: "비도 오고 그래서", artist: "헤이즈", query: "Heize You Clouds Rain" },
            { title: "우울한 편지", artist: "유재하", query: "유재하 우울한 편지" }
        ],
        "excited": [
            { title: "Uptown Funk", artist: "Mark Ronson", query: "Mark Ronson Uptown Funk" },
            { title: "밤양갱", artist: "비비", query: "비비 밤양갱" }
        ]
    };

    const songs = moodRecommendations[userData.dailyMood] || moodRecommendations["happy"];

    songs.forEach(item => {
        const card = document.createElement('div');
        card.className = 'song-card';
        card.innerHTML = `
            <div class="song-cover">🎵</div>
            <h4>${item.title}</h4>
            <p>${item.artist}</p>
        `;
        card.onclick = () => showSongModal(item);
        moodPlaylistContainer.appendChild(card);
    });
}

function setupMoodButtons() {
    const moodBtns = document.querySelectorAll('.mood-btn');
    moodBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            const mood = this.getAttribute('data-mood');
            finishMoodCheck(mood);
        });
    });
}

function finishMoodCheck(mood) {
    const today = new Date().toLocaleDateString();
    userData.dailyMood = mood;
    userData.lastMoodCheckDate = today;
    
    // 데이터 저장
    localStorage.setItem('musicAppUserData', JSON.stringify(userData));
    
    // UI 업데이트 및 홈으로 이동
    updateHomeUI();
    updateSettingsUI();
    updateLibraryUI();
    showScreen('home');
}


function updateSettingsUI() {
    document.getElementById('setting-name').textContent = userData.name;
    document.getElementById('setting-mbti').textContent = userData.mbti;
    document.getElementById('setting-artist').textContent = userData.artist || "없음";
}


// ==========================================================================
// 5. 하단 네비게이션 및 탭 (보관함) 로직
// ==========================================================================

function switchTab(tabName) {
    showScreen(tabName);
    
    // 하단 네비게이션 활성화 상태 변경
    document.querySelectorAll('#bottom-nav .nav-item').forEach(item => {
        item.classList.remove('active');
    });
    // 클릭한 탭의 인덱스로 활성화 (간단한 구현을 위해 이벤트 타겟 기반 대신 하드코딩)
    if(tabName === 'home') document.querySelectorAll('#bottom-nav .nav-item')[0].classList.add('active');
    if(tabName === 'settings') document.querySelectorAll('#bottom-nav .nav-item')[1].classList.add('active');
}

function setupTabs() {
    // 설정/보관함 화면 내부의 탭(저장한노래/청취기록/플레이리스트) 기능
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            // 버튼 활성화
            tabBtns.forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            
            // 콘텐츠 활성화
            const targetId = this.getAttribute('data-target');
            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.remove('active');
            });
            document.getElementById(targetId).classList.add('active');
        });
    });
}

function setupSearch() {
    const searchInput = document.getElementById('search-input');
    const searchBtn = document.getElementById('search-btn');

    if (searchInput && searchBtn) {
        // 검색 실행 함수
        const executeSearch = () => {
            const query = searchInput.value.trim();
            if (query) {
                // 이전: openMusicApp(query); 
                // 변경: 검색 결과를 화면에 렌더링합니다.
                renderSearchResults(query);
            } else {
                alert('검색어를 입력해주세요.');
            }
        };

        // 돋보기 아이콘 클릭 시 검색 실행
        searchBtn.addEventListener('click', executeSearch);

        // 엔터키 입력 시 검색 실행
        searchInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                executeSearch();
            }
        });
    }
}

// ==========================================================================
// 6. 검색 결과 및 보관함(모달) 로직
// ==========================================================================

let currentSelectedSong = null; // 현재 선택된(모달이 띄워진) 곡을 저장할 변수

// 검색 결과 리스트 렌더링 (임시 데이터 사용)
function renderSearchResults(query) {
    showScreen('search');
    
    document.getElementById('search-query-display').textContent = `"${query}" 검색 결과입니다.`;
    const container = document.getElementById('search-results-container');
    container.innerHTML = '';

    // --- 유명 아티스트 전용 곡 데이터베이스 (Mock) ---
    const artistDb = {
        "뉴진스": [
            { title: "Ditto", artist: "NewJeans", query: "NewJeans Ditto" },
            { title: "Hype Boy", artist: "NewJeans", query: "NewJeans Hype Boy" },
            { title: "OMG", artist: "NewJeans", query: "NewJeans OMG" },
            { title: "Attention", artist: "NewJeans", query: "NewJeans Attention" },
            { title: "Super Shy", artist: "NewJeans", query: "NewJeans Super Shy" }
        ],
        "newjeans": "뉴진스",
        "아이유": [
            { title: "Love wins all", artist: "아이유", query: "아이유 Love wins all" },
            { title: "밤편지", artist: "아이유", query: "아이유 밤편지" },
            { title: "에잇 (Eight)", artist: "아이유", query: "아이유 에잇" },
            { title: "Celebrity", artist: "아이유", query: "아이유 Celebrity" },
            { title: "분홍신", artist: "아이유", query: "아이유 분홍신" }
        ],
        "iu": "아이유",
        "방탄소년단": [
            { title: "Dynamite", artist: "BTS", query: "BTS Dynamite" },
            { title: "Butter", artist: "BTS", query: "BTS Butter" },
            { title: "봄날", artist: "BTS", query: "BTS 봄날" },
            { title: "Permission to Dance", artist: "BTS", query: "BTS Permission to Dance" },
            { title: "Boy With Luv", artist: "BTS", query: "BTS Boy With Luv" }
        ],
        "bts": "방탄소년단",
        "블랙핑크": [
            { title: "How You Like That", artist: "BLACKPINK", query: "BLACKPINK How You Like That" },
            { title: "Kill This Love", artist: "BLACKPINK", query: "BLACKPINK Kill This Love" },
            { title: "DDU-DU DDU-DU", artist: "BLACKPINK", query: "BLACKPINK DDU-DU DDU-DU" },
            { title: "Pink Venom", artist: "BLACKPINK", query: "BLACKPINK Pink Venom" }
        ],
        "blackpink": "블랙핑크",
        "아이브": [
            { title: "I AM", artist: "IVE", query: "IVE I AM" },
            { title: "LOVE DIVE", artist: "IVE", query: "IVE LOVE DIVE" },
            { title: "After LIKE", artist: "IVE", query: "IVE After LIKE" },
            { title: "Baddie", artist: "IVE", query: "IVE Baddie" }
        ],
        "ive": "아이브",
        "르세라핌": [
            { title: "EASY", artist: "LE SSERAFIM", query: "LE SSERAFIM EASY" },
            { title: "Perfect Night", artist: "LE SSERAFIM", query: "LE SSERAFIM Perfect Night" },
            { title: "UNFORGIVEN", artist: "LE SSERAFIM", query: "LE SSERAFIM UNFORGIVEN" },
            { title: "ANTIFRAGILE", artist: "LE SSERAFIM", query: "LE SSERAFIM ANTIFRAGILE" }
        ],
        "lesserafim": "르세라핌",
        "에스파": [
            { title: "Supernova", artist: "aespa", query: "aespa Supernova" },
            { title: "Next Level", artist: "aespa", query: "aespa Next Level" },
            { title: "Drama", artist: "aespa", query: "aespa Drama" },
            { title: "Spicy", artist: "aespa", query: "aespa Spicy" }
        ],
        "aespa": "에스파",
        "데이식스": [
            { title: "한 페이지가 될 수 있게", artist: "DAY6", query: "DAY6 한 페이지가 될 수 있게" },
            { title: "예뻤어", artist: "DAY6", query: "DAY6 예뻤어" },
            { title: "Welcome to the Show", artist: "DAY6", query: "DAY6 Welcome to the Show" },
            { title: "해피", artist: "DAY6", query: "DAY6 HAPPY" }
        ],
        "day6": "데이식스",
        "찰리푸스": [
            { title: "Left and Right", artist: "Charlie Puth", query: "Charlie Puth Left and Right" },
            { title: "Dangerously", artist: "Charlie Puth", query: "Charlie Puth Dangerously" },
            { title: "Attention", artist: "Charlie Puth", query: "Charlie Puth Attention" },
            { title: "Light Switch", artist: "Charlie Puth", query: "Charlie Puth Light Switch" }
        ],
        "charlieputh": "찰리푸스"
    };

    let mockResults = [];
    const lowerQuery = query.toLowerCase().replace(/\s/g, ''); // 검색어에서 공백 제거 및 소문자화

    // 검색어에 해당하는 아티스트 찾기
    let targetKey = null;
    for (const key in artistDb) {
        if (lowerQuery.includes(key)) {
            targetKey = key;
            break;
        }
    }

    if (targetKey) {
        // 별칭(Alias) 처리: 만약 값이 문자열이면 해당 키의 배열을 다시 찾음
        const data = artistDb[targetKey];
        mockResults = typeof data === 'string' ? artistDb[data] : data;
        
        // 데이터베이스에 있는 결과는 즉시 렌더링
        renderList(mockResults, container);
    } else {
        // --- 데이터베이스에 없는 경우: AI에게 실시간으로 물어보기 ---
        renderLoading(container); // 로딩 메시지 표시
        
        fetchSearchDataFromAi(query).then(results => {
            container.innerHTML = '';
            renderList(results, container);
        }).catch(err => {
            // AI 검색 실패 시 기본 모의 데이터 생성
            console.error("AI 검색 오류:", err);
            mockResults = [
                { title: `${query} 베스트 곡`, artist: 'Various Artists', query: `${query} 베스트` },
                { title: `${query} 라이브 버전`, artist: 'Unknown Artist', query: `${query} 라이브` },
                { title: `${query} 커버 (Acoustic)`, artist: 'Cover Singer', query: `${query} 어쿠스틱 커버` },
                { title: `${query} Remix`, artist: 'DJ Mix', query: `${query} 리믹스` }
            ];
            container.innerHTML = '';
            renderList(mockResults, container);
        });
    }
}

// AI를 이용한 실시간 곡 검색 함수
async function fetchSearchDataFromAi(query) {
    const promptText = `
    너는 음악 전문가야. 사용자가 검색한 "${query}"와(과) 가장 관련 깊은 실제 노래 5개를 추천해줘.
    만약 검색어가 아티스트라면 그 아티스트의 대표곡을, 노래 제목이라면 그 노래와 비슷한 분위기의 곡을 알려줘.
    
    응답은 반드시 아래의 JSON 형식으로만 줘. (다른 말은 하지 마)
    [
      { "title": "노래 제목 1", "artist": "가수 이름 1", "query": "가수1 노래제목1" },
      { "title": "노래 제목 2", "artist": "가수 이름 2", "query": "가수2 노래제목2" },
      { "title": "노래 제목 3", "artist": "가수 이름 3", "query": "가수3 노래제목3" },
      { "title": "노래 제목 4", "artist": "가수 이름 4", "query": "가수4 노래제목4" },
      { "title": "노래 제목 5", "artist": "가수 이름 5", "query": "가수5 노래제목5" }
    ]`;

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }] }],
                generationConfig: { responseMimeType: "application/json" }
            })
        });

        if (!response.ok) throw new Error("API 요청 실패");

        const data = await response.json();
        const jsonString = data.candidates[0].content.parts[0].text;
        return JSON.parse(jsonString);

    } catch (error) {
        throw error;
    }
}

// 로딩 상태 표시 함수
function renderLoading(container) {
    container.innerHTML = `
        <div style="text-align:center; padding: 20px;">
            <div class="spinner" style="width:30px; height:30px; margin: 0 auto 10px;"></div>
            <p class="small-text">AI가 실제 곡 정보를 찾는 중...</p>
        </div>
    `;
}

// 리스트 렌더링 공통 로직
function renderList(results, container) {
    results.forEach(song => {
        const item = document.createElement('div');
        item.className = 'list-item';
        item.innerHTML = `
            <div class="list-item-icon">🎵</div>
            <div class="list-item-info">
                <div class="list-item-title">${song.title}</div>
                <div class="list-item-artist">${song.artist}</div>
            </div>
        `;
        item.onclick = () => showSongModal(song);
        container.appendChild(item);
    });
}

// 모달 공통 닫기 함수
function closeModal(modalId) {
    document.getElementById(modalId).classList.add('hidden');
}

// 곡 상세 모달 띄우기
function showSongModal(song) {
    currentSelectedSong = song; // 나중을 위해 현재 곡 저장
    document.getElementById('modal-song-title').textContent = song.title;
    document.getElementById('modal-song-artist').textContent = song.artist;
    
    // 버튼 클릭 시 수행할 함수 연결 (클로저 문제 방지를 위해 익명함수로 감쌈)
    document.getElementById('modal-listen-btn').onclick = () => playSong(song);
    document.getElementById('modal-save-btn').onclick = () => saveSong(song);
    document.getElementById('modal-playlist-btn').onclick = () => showPlaylistModal();

    document.getElementById('song-detail-modal').classList.remove('hidden');
}

// 1. 노래 듣기 (기록에 남기고 이동)
function playSong(song) {
    // history 배열에 없다면 추가
    const exists = userData.history.find(s => s.query === song.query);
    if (!exists) {
        userData.history.push(song);
        saveUserData(); // 로컬 스토리지 업데이트
    }
    
    closeModal('song-detail-modal');
    openMusicApp(song.query); // 원래 연결하려던 음악 앱 열기
}

// 2. 노래 저장하기
function saveSong(song) {
    const exists = userData.savedSongs.find(s => s.query === song.query);
    if (!exists) {
        userData.savedSongs.push(song);
        saveUserData();
        alert(`'${song.title}'이(가) 저장되었습니다! ❤️`);
    } else {
        alert('이미 저장된 곡입니다.');
    }
}

// 3. 플레이리스트 추가 모달 띄우기
function showPlaylistModal() {
    closeModal('song-detail-modal'); // 먼저 열려있던 상세 모달은 닫음
    renderPlaylistOptions();
    document.getElementById('playlist-modal').classList.remove('hidden');
}

// 기존 플레이리스트 목록 렌더링
function renderPlaylistOptions() {
    const container = document.getElementById('playlist-options');
    container.innerHTML = '';
    
    if (!userData.playlists) userData.playlists = {};
    const playlistNames = Object.keys(userData.playlists);
    
    if (playlistNames.length === 0) {
        container.innerHTML = '<p class="small-text">아직 플레이리스트가 없습니다.</p>';
        return;
    }

    playlistNames.forEach(name => {
        const item = document.createElement('div');
        item.className = 'playlist-item';
        item.textContent = `📁 ${name} (${userData.playlists[name].length}곡)`;
        // 해당 플레이리스트 클릭 시 곡을 추가
        item.onclick = () => addSongToPlaylist(name);
        container.appendChild(item);
    });
}

// 새 플레이리스트 만들기
function createNewPlaylist() {
    const input = document.getElementById('new-playlist-input');
    const newName = input.value.trim();
    
    if (!newName) {
        alert('플레이리스트 이름을 입력해주세요.');
        return;
    }
    if (!userData.playlists) userData.playlists = {};
    if (userData.playlists[newName]) {
        alert('이미 존재하는 이름입니다.');
        return;
    }

    // 빈 배열로 초기화하여 플레이리스트 생성
    userData.playlists[newName] = [];
    saveUserData();
    input.value = '';
    
    // 생성과 동시에 현재 곡을 그곳에 추가합니다.
    addSongToPlaylist(newName);
}

// 특정 플레이리스트에 곡 추가
function addSongToPlaylist(playlistName) {
    if (!currentSelectedSong) return;
    
    const list = userData.playlists[playlistName];
    const exists = list.find(s => s.query === currentSelectedSong.query);
    
    if (!exists) {
        list.push(currentSelectedSong);
        saveUserData();
        alert(`'${currentSelectedSong.title}'이(가) [${playlistName}]에 추가되었습니다!`);
    } else {
        alert('이 플레이리스트에 이미 같은 곡이 있습니다.');
    }
    closeModal('playlist-modal');
}

// 데이터 저장 유틸리티 함수
function saveUserData() {
    localStorage.setItem('musicAppUserData', JSON.stringify(userData));
    updateLibraryUI(); // 데이터가 변경될 때마다 설정 창의 보관함 리스트도 갱신
}

// 설정 탭의 보관함 데이터(청취 기록, 저장한 곡, 플레이리스트)를 렌더링하는 함수
function updateLibraryUI() {
    // 1. 저장한 노래 탭 렌더링
    const savedContainer = document.getElementById('saved-tab');
    if (userData.savedSongs && userData.savedSongs.length > 0) {
        savedContainer.innerHTML = '';
        userData.savedSongs.forEach(song => {
            savedContainer.appendChild(createListElement(song));
        });
    } else {
        savedContainer.innerHTML = '<p>저장된 노래가 아직 없습니다.</p>';
    }

    // 2. 청취 기록 탭 렌더링
    const historyContainer = document.getElementById('history-tab');
    if (userData.history && userData.history.length > 0) {
        historyContainer.innerHTML = '';
        // 최신순으로 보여주기 위해 배열 복사 후 뒤집기(reverse)
        [...userData.history].reverse().forEach(song => {
            historyContainer.appendChild(createListElement(song));
        });
    } else {
        historyContainer.innerHTML = '<p>최근 들은 노래 기록이 없습니다.</p>';
    }

    // 3. 내 플레이리스트 탭 렌더링
    const playlistTabContainer = document.getElementById('playlist-tab');
    if (userData.playlists && Object.keys(userData.playlists).length > 0) {
        playlistTabContainer.innerHTML = '';
        Object.keys(userData.playlists).forEach(name => {
            const listWrap = document.createElement('div');
            listWrap.style.marginBottom = '20px';
            listWrap.innerHTML = `<h3 style="margin-bottom:10px;">📁 ${name}</h3>`;
            
            const songs = userData.playlists[name];
            if (songs.length === 0) {
                listWrap.innerHTML += '<p class="small-text">비어 있습니다.</p>';
            } else {
                songs.forEach(song => {
                    listWrap.appendChild(createListElement(song));
                });
            }
            playlistTabContainer.appendChild(listWrap);
        });
    } else {
        playlistTabContainer.innerHTML = '<p>내가 만든 플레이리스트가 없습니다.</p>';
    }
}

// 여러 곳에서 쓸 리스트 아이템 공통 생성기
function createListElement(song) {
    const item = document.createElement('div');
    item.className = 'list-item';
    item.innerHTML = `
        <div class="list-item-icon">🎵</div>
        <div class="list-item-info">
            <div class="list-item-title">${song.title}</div>
            <div class="list-item-artist">${song.artist}</div>
        </div>
    `;
    // 보관함의 아이템을 클릭해도 곡 상세 모달을 다시 띄웁니다.
    item.onclick = () => showSongModal(song);
    return item;
}

// 앱 초기화 (설문조사부터 다시 하기)
function resetApp() {
    if(confirm("모든 설정과 기록을 지우고 처음부터 다시 하시겠습니까?")) {
        localStorage.removeItem('musicAppUserData');
        userData = { name: "", mbti: "", artist: "", tastes: [], musicApp: "youtube", theme: "theme-dark", history: [], savedSongs: [], playlists: {} };
        aiResultCache = null; // AI 결과 캐시도 초기화
        location.reload(); // 페이지 새로고침
    }
}
