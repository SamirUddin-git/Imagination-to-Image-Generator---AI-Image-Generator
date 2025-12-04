<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Imagination to Image Generator</title>
    <!-- Load Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- Use Inter font -->
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap');
        body {
            font-family: 'Inter', sans-serif;
            background-color: #f4f7f9;
        }
    </style>
</head>
<body class="min-h-screen flex flex-col items-center p-4 bg-gray-50">

    <div class="w-full max-w-4xl bg-white shadow-xl rounded-2xl p-6 md:p-10 mt-8">
        <!-- New Title -->
        <h1 class="text-4xl font-extrabold text-center text-indigo-700 mb-6 tracking-tight">
            Imagination to Image Generator
        </h1>
        <p class="text-center text-gray-500 mb-8">
            Describe your vision and watch the AI bring it to life.
        </p>

        <!-- Input Section -->
        <div class="flex flex-col md:flex-row gap-4 mb-6">
            <input type="text" id="promptInput" placeholder="e.g., A whimsical castle floating on a cloud, digital art, 4k"
                   class="flex-grow p-3 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 shadow-sm text-gray-700">
            <button id="generateBtn"
                    class="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-lg shadow-md transition duration-300 ease-in-out transform hover:scale-[1.01] active:scale-95 disabled:opacity-50">
                Generate Image
            </button>
        </div>

        <!-- Generation Status and Output -->
        <div id="statusMessage" class="text-center text-sm mb-4 text-red-500 min-h-[1.5rem]"></div>

        <!-- Image Container -->
        <div class="relative min-h-[300px] bg-gray-200 rounded-xl overflow-hidden shadow-inner flex items-center justify-center">
            <img id="generatedImage" src="" alt="Generated AI Image" class="hidden w-full h-full object-cover">
            
            <!-- Loading Indicator -->
            <div id="loadingIndicator" class="hidden flex flex-col items-center justify-center p-8">
                <svg class="animate-spin h-10 w-10 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <p class="mt-4 text-gray-600 font-medium">Generating your masterpiece...</p>
            </div>

            <!-- Placeholder Message -->
            <p id="placeholderText" class="text-gray-500 italic text-center p-4 absolute">
                Your AI-generated image will appear here.
            </p>
        </div>
    </div>

    <script type="module">
        // --- Firebase/Auth Setup (Mandatory but not strictly needed for this API call) ---
        import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
        import { getAuth, signInAnonymously, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
        import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
        
        // Global variables provided by the Canvas environment
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
        const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
        const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;
        
        let db, auth;
        
        const initFirebase = async () => {
            if (Object.keys(firebaseConfig).length > 0) {
                try {
                    const app = initializeApp(firebaseConfig);
                    db = getFirestore(app);
                    auth = getAuth(app);
                    
                    if (initialAuthToken) {
                        await signInWithCustomToken(auth, initialAuthToken);
                        console.log("Firebase signed in with custom token.");
                    } else {
                        await signInAnonymously(auth);
                        console.log("Firebase signed in anonymously.");
                    }
                } catch (error) {
                    console.error("Firebase initialization failed:", error);
                }
            } else {
                console.warn("Firebase config not available. Proceeding without persistent storage.");
            }
        };

        // Initialize Firebase on load (non-blocking)
        initFirebase();

        // --- AI Image Generation Logic (The Core API Call) ---

        const promptInput = document.getElementById('promptInput');
        const generateBtn = document.getElementById('generateBtn');
        const generatedImage = document.getElementById('generatedImage');
        const loadingIndicator = document.getElementById('loadingIndicator');
        const statusMessage = document.getElementById('statusMessage');
        const placeholderText = document.getElementById('placeholderText');

        // Imagen API endpoint for image generation
        const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict`;
        const API_KEY = ""; // Key is injected by the environment if empty

        // Utility function for exponential backoff retry logic
        async function fetchWithRetry(url, options, maxRetries = 5) {
            for (let i = 0; i < maxRetries; i++) {
                try {
                    const response = await fetch(url, options);
                    if (response.status !== 429) { // Not Too Many Requests
                        return response;
                    }
                    console.log(`API rate limit hit. Retrying in ${2 ** i} seconds...`);
                } catch (error) {
                    // Only log error if not a temporary server issue or network failure
                    if (i === maxRetries - 1) throw error;
                    console.warn(`Fetch attempt ${i + 1} failed, retrying...`);
                }
                await new Promise(resolve => setTimeout(resolve, (2 ** i) * 1000));
            }
            throw new Error('Max retries exceeded.');
        }

        async function generateImage() {
            const userPrompt = promptInput.value.trim();

            if (!userPrompt) {
                statusMessage.textContent = 'Please enter a detailed prompt to generate an image.';
                return;
            }

            // UI state management: start loading
            generateBtn.disabled = true;
            statusMessage.textContent = '';
            generatedImage.classList.add('hidden');
            placeholderText.classList.add('hidden');
            loadingIndicator.classList.remove('hidden');

            try {
                const payload = {
                    instances: {
                        prompt: userPrompt
                    },
                    parameters: {
                        sampleCount: 1,
                        outputMimeType: "image/png" // Ensure PNG output for base64
                    }
                };

                const response = await fetchWithRetry(`${API_URL}?key=${API_KEY}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const result = await response.json();

                if (!response.ok || result.error) {
                    throw new Error(result.error?.message || 'Failed to generate image from API.');
                }
                
                const base64Data = result?.predictions?.[0]?.bytesBase64Encoded;

                if (base64Data) {
                    const imageUrl = `data:image/png;base64,${base64Data}`;
                    generatedImage.src = imageUrl;
                    generatedImage.classList.remove('hidden');
                    statusMessage.textContent = 'Image generated successfully!';
                } else {
                    statusMessage.textContent = 'Image generation was successful, but no image data was returned.';
                }

            } catch (error) {
                console.error("Generation Error:", error);
                statusMessage.textContent = `Error: ${error.message}`;
                placeholderText.classList.remove('hidden'); // Show placeholder on error
                generatedImage.classList.add('hidden');
            } finally {
                // UI state management: stop loading
                generateBtn.disabled = false;
                loadingIndicator.classList.add('hidden');
            }
        }

        generateBtn.addEventListener('click', generateImage);
        
        promptInput.addEventListener('keypress', (event) => {
            if (event.key === 'Enter') {
                generateImage();
            }
        });
    </script>
</body>
</html>