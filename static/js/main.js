// App State
let state = {
    releases: [],
    filteredReleases: [],
    searchQuery: '',
    activeFilter: 'all',
    viewMode: 'grid', // 'grid' or 'list'
    isLoading: false,
    selectedRelease: null
};

// SVG Progress Ring Circle Circumference
const RING_CIRCUMFERENCE = 56.54; // 2 * Math.PI * 9

// DOM Elements
const elements = {
    btnRefresh: document.getElementById('btn-refresh'),
    iconRefresh: document.getElementById('icon-refresh'),
    lastUpdated: document.getElementById('last-updated'),
    searchInput: document.getElementById('search-input'),
    searchClearBtn: document.getElementById('search-clear-btn'),
    filterPills: document.getElementById('filter-pills'),
    releasesGrid: document.getElementById('releases-grid'),
    emptyState: document.getElementById('empty-state'),
    btnClearFilters: document.getElementById('btn-clear-filters'),
    errorBanner: document.getElementById('error-banner'),
    errorMessage: document.getElementById('error-message'),
    btnErrorRetry: document.getElementById('btn-error-retry'),
    resultsCount: document.getElementById('results-count'),
    viewGrid: document.getElementById('view-grid'),
    viewList: document.getElementById('view-list'),
    
    // Modal Elements
    tweetModal: document.getElementById('tweet-modal'),
    tweetTextArea: document.getElementById('tweet-text-area'),
    tweetSourcePreview: document.getElementById('tweet-source-preview'),
    charCounter: document.getElementById('char-counter'),
    charProgress: document.getElementById('char-progress'),
    btnModalClose: document.getElementById('btn-modal-close'),
    btnModalCancel: document.getElementById('btn-modal-cancel'),
    btnTweetPost: document.getElementById('btn-tweet-post')
};

// Initial setup
document.addEventListener('DOMContentLoaded', () => {
    // Event Listeners
    elements.btnRefresh.addEventListener('click', fetchReleases);
    elements.btnErrorRetry.addEventListener('click', fetchReleases);
    elements.searchInput.addEventListener('input', handleSearch);
    elements.searchClearBtn.addEventListener('click', clearSearch);
    elements.btnClearFilters.addEventListener('click', resetAllFilters);
    
    // View Modes
    elements.viewGrid.addEventListener('click', () => setViewMode('grid'));
    elements.viewList.addEventListener('click', () => setViewMode('list'));
    
    // Filter Pills Event Delegation
    elements.filterPills.addEventListener('click', handleFilterClick);
    
    // Modal Event Listeners
    elements.btnModalClose.addEventListener('click', closeTweetModal);
    elements.btnModalCancel.addEventListener('click', closeTweetModal);
    elements.tweetTextArea.addEventListener('input', updateCharCounter);
    elements.btnTweetPost.addEventListener('click', executeTweet);
    
    // Close modal on escape key or clicking outside container
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && elements.tweetModal.style.display !== 'none') {
            closeTweetModal();
        }
    });
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) {
            closeTweetModal();
        }
    });
    
    // Initial fetch
    fetchReleases();
});

// Fetch Release Notes from Flask API
async function fetchReleases() {
    if (state.isLoading) return;
    
    setLoadingState(true);
    elements.errorBanner.style.display = 'none';
    
    try {
        const response = await fetch('/api/releases');
        const result = await response.json();
        
        if (response.ok && result.status === 'success') {
            state.releases = result.data;
            updateLastUpdatedTime();
            applyFiltersAndSearch();
        } else {
            throw new Error(result.message || 'Failed to fetch release notes.');
        }
    } catch (error) {
        console.error('Fetch error:', error);
        elements.errorMessage.textContent = error.message || 'Could not connect to the release feed. Check the server connection.';
        elements.errorBanner.style.display = 'flex';
        // Hide skeletons and show empty/error
        elements.releasesGrid.innerHTML = '';
    } finally {
        setLoadingState(false);
    }
}

// Set Loading UI State
function setLoadingState(loading) {
    state.isLoading = loading;
    if (loading) {
        elements.iconRefresh.classList.add('spin');
        elements.btnRefresh.disabled = true;
        renderSkeletons();
    } else {
        elements.iconRefresh.classList.remove('spin');
        elements.btnRefresh.disabled = false;
    }
}

// Update Last Updated Timestamp
function updateLastUpdatedTime() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    elements.lastUpdated.textContent = `Last synced: ${timeStr}`;
}

// Render skeleton loaders
function renderSkeletons() {
    elements.emptyState.style.display = 'none';
    elements.releasesGrid.innerHTML = Array(6)
        .fill(0)
        .map(() => `<div class="skeleton-card"></div>`)
        .join('');
}

// Handle Search Input
function handleSearch(e) {
    state.searchQuery = e.target.value;
    
    // Show/hide clear search button
    if (state.searchQuery) {
        elements.searchClearBtn.style.display = 'flex';
    } else {
        elements.searchClearBtn.style.display = 'none';
    }
    
    applyFiltersAndSearch();
}

// Clear Search Input
function clearSearch() {
    elements.searchInput.value = '';
    state.searchQuery = '';
    elements.searchClearBtn.style.display = 'none';
    applyFiltersAndSearch();
}

// Reset all filter controls
function resetAllFilters() {
    clearSearch();
    setActivePill('all');
}

// Handle Filter Pill Click
function handleFilterClick(e) {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    
    const filterType = pill.dataset.type;
    setActivePill(filterType);
}

// Set Active Filter Pill CSS
function setActivePill(filterType) {
    state.activeFilter = filterType;
    
    // Update pills styling
    const pills = elements.filterPills.querySelectorAll('.filter-pill');
    pills.forEach(pill => {
        if (pill.dataset.type === filterType) {
            pill.classList.add('active');
        } else {
            pill.classList.remove('active');
        }
    });
    
    applyFiltersAndSearch();
}

// Set Layout View Mode
function setViewMode(mode) {
    state.viewMode = mode;
    
    if (mode === 'list') {
        elements.viewList.classList.add('active');
        elements.viewGrid.classList.remove('active');
        elements.releasesGrid.classList.add('list-view');
    } else {
        elements.viewGrid.classList.add('active');
        elements.viewList.classList.remove('active');
        elements.releasesGrid.classList.remove('list-view');
    }
}

// Apply filter and search query to list
function applyFiltersAndSearch() {
    const query = state.searchQuery.toLowerCase().trim();
    const filter = state.activeFilter;
    
    state.filteredReleases = state.releases.filter(item => {
        // 1. Type Filter
        const matchesType = (filter === 'all') || 
            (item.type.toLowerCase() === filter);
            
        // 2. Search Query Filter
        const matchesSearch = !query || 
            item.text.toLowerCase().includes(query) || 
            item.type.toLowerCase().includes(query) || 
            item.date.toLowerCase().includes(query);
            
        return matchesType && matchesSearch;
    });
    
    renderReleases();
}

// Render filtered release cards
function renderReleases() {
    elements.releasesGrid.innerHTML = '';
    const items = state.filteredReleases;
    
    // Update count text
    elements.resultsCount.textContent = `Showing ${items.length} update${items.length === 1 ? '' : 's'}`;
    
    if (items.length === 0) {
        elements.emptyState.style.display = 'block';
        return;
    }
    
    elements.emptyState.style.display = 'none';
    
    const fragment = document.createDocumentFragment();
    
    items.forEach(item => {
        const card = document.createElement('div');
        const typeSlug = item.type.toLowerCase().replace(/\W+/g, '');
        card.className = `release-card type-${typeSlug}`;
        card.dataset.id = item.id;
        
        // Define badge class modifier
        let badgeClass = 'badge-general';
        if (['feature', 'announcement', 'issue', 'deprecation'].includes(typeSlug)) {
            badgeClass = `badge-${typeSlug}`;
        }
        
        card.innerHTML = `
            <div class="card-meta">
                <span class="card-date">${item.date}</span>
                <span class="badge ${badgeClass}">${item.type}</span>
            </div>
            <div class="card-content">
                ${item.html}
            </div>
            <div class="card-actions">
                <button class="btn-card-tweet" title="Share update on X/Twitter">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path>
                    </svg>
                    <span>Tweet update</span>
                </button>
            </div>
        `;
        
        // Tweet button event listener
        const btnTweet = card.querySelector('.btn-card-tweet');
        btnTweet.addEventListener('click', (e) => {
            e.stopPropagation();
            openTweetModal(item);
        });
        
        // Clicking the card highlights it
        card.addEventListener('click', () => {
            document.querySelectorAll('.release-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
        });
        
        fragment.appendChild(card);
    });
    
    elements.releasesGrid.appendChild(fragment);
}

// Twitter Composer Modal Operations
function openTweetModal(item) {
    state.selectedRelease = item;
    
    // Pre-populate tweet draft
    const link = "https://cloud.google.com/bigquery/docs/release-notes";
    const tags = "#BigQuery #GoogleCloud";
    const prefix = `BigQuery ${item.type} (${item.date}): `;
    
    // Max characters allowed for text before overflow
    const maxTextLen = 280 - prefix.length - link.length - tags.length - 4; // 4 spaces
    
    let bodyText = item.text;
    if (bodyText.length > maxTextLen) {
        bodyText = bodyText.substring(0, maxTextLen - 3) + "...";
    }
    
    const draftText = `${prefix}${bodyText} ${link} ${tags}`;
    elements.tweetTextArea.value = draftText;
    
    // Add raw preview of update
    elements.tweetSourcePreview.textContent = `${item.date} - [${item.type}]: ${item.text}`;
    
    // Show Modal
    elements.tweetModal.style.display = 'flex';
    elements.tweetTextArea.focus();
    
    updateCharCounter();
}

function closeTweetModal() {
    elements.tweetModal.style.display = 'none';
    state.selectedRelease = null;
}

// Update Character Counter and Ring SVG Animation
function updateCharCounter() {
    const len = elements.tweetTextArea.value.length;
    elements.charCounter.textContent = `${len} / 280`;
    
    const percentage = Math.min((len / 280) * 100, 100);
    const offset = RING_CIRCUMFERENCE - (percentage / 100) * RING_CIRCUMFERENCE;
    elements.charProgress.style.strokeDashoffset = offset;
    
    // Style adjustments based on length
    if (len > 280) {
        elements.charCounter.style.color = '#ef4444'; // Red
        elements.charProgress.style.stroke = '#ef4444';
        elements.btnTweetPost.disabled = true;
        elements.btnTweetPost.style.opacity = 0.5;
    } else if (len >= 260) {
        elements.charCounter.style.color = '#f59e0b'; // Amber warning
        elements.charProgress.style.stroke = '#f59e0b';
        elements.btnTweetPost.disabled = false;
        elements.btnTweetPost.style.opacity = 1;
    } else {
        elements.charCounter.style.color = 'var(--text-secondary)';
        elements.charProgress.style.stroke = 'var(--twitter-btn)';
        elements.btnTweetPost.disabled = false;
        elements.btnTweetPost.style.opacity = 1;
    }
}

// Send tweet text to X/Twitter web intent
function executeTweet() {
    const tweetText = elements.tweetTextArea.value;
    if (tweetText.length > 280) return;
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    
    closeTweetModal();
}
