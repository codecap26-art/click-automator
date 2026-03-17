(function() {
    let recording = false;
    let playback = false;
    let macro = [];
    let playbackIndex = 0;
    
    // UI Elements
    let recordingIndicator = null;

    // Helper: Generate a unique selector for an element
    function getUniqueSelector(el) {
        if (el.id) return `#${CSS.escape(el.id)}`;
        
        // Try stable classes or specific attributes
        const stableSelectors = [
            '[id*="gsi"]', '.nsm7Bb-HzV7m-LgbsSe', '[role="button"]', 
            'button', 'a', 'input[type="submit"]', '[data-testid]'
        ];
        
        for (let sel of stableSelectors) {
            if (el.matches(sel)) {
                // Check if unique in this document/frame
                if (document.querySelectorAll(sel).length === 1) return sel;
            }
        }

        // Parent-child path for more specificity
        let path = [];
        let cur = el;
        while (cur && cur.nodeType === Node.ELEMENT_NODE) {
            let selector = cur.nodeName.toLowerCase();
            if (cur.id) {
                selector += `#${CSS.escape(cur.id)}`;
                path.unshift(selector);
                break;
            } else {
                let sib = cur, nth = 1;
                while (sib = sib.previousElementSibling) {
                    if (sib.nodeName.toLowerCase() == selector) nth++;
                }
                if (nth != 1) selector += `:nth-of-type(${nth})`;
            }
            path.unshift(selector);
            cur = cur.parentNode;
        }
        return path.join(" > ");
    }

    function flashElement(el) {
        const originalOutline = el.style.outline;
        el.style.outline = '3px solid #ff4757';
        setTimeout(() => el.style.outline = originalOutline, 200);
    }

    // Toggle Recording
    async function toggleRecording() {
        recording = !recording;
        const data = await chrome.storage.local.get(['savedMacro']);
        if (recording) {
            macro = []; // Reset on new start in this session
            if (window.top === window) showRecordingIndicator();
            await chrome.storage.local.set({ isRecording: true, savedMacro: [] });
            console.log("Recording started...");
        } else {
            hideRecordingIndicator();
            await chrome.storage.local.set({ isRecording: false });
            console.log("Recording stopped.");
        }
    }

    function showRecordingIndicator() {
        if (!recordingIndicator) {
            recordingIndicator = document.createElement('div');
            recordingIndicator.className = 'click-automator-recording-indicator';
            recordingIndicator.innerHTML = '<span>REC</span>';
            document.body.appendChild(recordingIndicator);
        }
    }

    function hideRecordingIndicator() {
        if (recordingIndicator) {
            recordingIndicator.remove();
            recordingIndicator = null;
        }
    }

    function createRipple(x, y) {
        const ripple = document.createElement('div');
        ripple.style.position = 'fixed';
        ripple.style.left = (x - 10) + 'px';
        ripple.style.top = (y - 10) + 'px';
        ripple.style.width = '20px';
        ripple.style.height = '20px';
        ripple.style.background = 'rgba(255, 71, 87, 0.5)';
        ripple.style.borderRadius = '50%';
        ripple.style.pointerEvents = 'none';
        ripple.style.zIndex = '2147483647';
        ripple.style.transition = 'transform 0.4s ease-out, opacity 0.4s ease-out';
        ripple.style.transform = 'scale(1)';
        document.body.appendChild(ripple);
        
        requestAnimationFrame(() => {
            ripple.style.transform = 'scale(4)';
            ripple.style.opacity = '0';
        });
        setTimeout(() => ripple.remove(), 400);
    }

    // Handle Clicks during Recording
    document.addEventListener('click', async (e) => {
        const data = await chrome.storage.local.get(['isRecording', 'savedMacro']);
        if (!data.isRecording) return;
        
        const selector = getUniqueSelector(e.target);
        const currentMacro = data.savedMacro || [];
        
        currentMacro.push({
            selector: selector,
            url: window.location.href
        });
        
        createRipple(e.clientX, e.clientY);
        flashElement(e.target);
        console.log("Recorded click:", selector);
        await chrome.storage.local.set({ savedMacro: currentMacro });
    }, true);

    // Playback Logic
    async function startPlayback() {
        const data = await chrome.storage.local.get(['savedMacro']);
        if (!data.savedMacro || data.savedMacro.length === 0) {
            alert("No clicks recorded yet. Press 'r' to record some!");
            return;
        }
        
        await chrome.storage.local.set({ 
            playbackIndex: 0, 
            isPlaying: true,
            isRecording: false 
        });
        recording = false;
        hideRecordingIndicator();

        executeNextStep();
    }

    async function executeNextStep() {
        const data = await chrome.storage.local.get(['savedMacro', 'playbackIndex', 'isPlaying']);
        if (!data.isPlaying) return;

        const index = data.playbackIndex;
        const macroArray = data.savedMacro;

        if (index >= macroArray.length) {
            console.log("Playback finished.");
            await chrome.storage.local.set({ isPlaying: false, playbackIndex: 0 });
            return;
        }

        const step = macroArray[index];
        const element = document.querySelector(step.selector);

        if (element) {
            console.log(`Step ${index + 1}: Clicking ${step.selector}`);
            
            await chrome.storage.local.set({ playbackIndex: index + 1 });
            
            const clickEvent = new MouseEvent('click', {
                view: window,
                bubbles: true,
                cancelable: true
            });
            element.dispatchEvent(clickEvent);
            flashElement(element);
            
            // Execute next step immediately for speed
            setTimeout(executeNextStep, 50); 
        } else {
            // Wait slightly longer if element isn't found (likely page loading)
            setTimeout(executeNextStep, 200);
        }
    }

    // Key Handling
    function handleKeydown(e) {
        if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable) {
            return;
        }

        const key = e.key.toLowerCase();
        if (key === 'r') {
            e.preventDefault();
            toggleRecording();
        } else if (key === 'z') {
            e.preventDefault();
            startPlayback();
        } else if (key === 'c') {
            e.preventDefault();
            chrome.storage.local.set({ savedMacro: [], playbackIndex: 0, isPlaying: false, isRecording: false });
            recording = false;
            hideRecordingIndicator();
            console.log("Recording cleared.");
        }
    }

    window.addEventListener('keydown', handleKeydown, true);

    // Initial State Check
    (async function init() {
        const data = await chrome.storage.local.get(['isPlaying', 'isRecording']);
        if (data.isRecording && window.top === window) {
            showRecordingIndicator();
        }
        if (data.isPlaying) {
            executeNextStep();
        }
    })();

})();
