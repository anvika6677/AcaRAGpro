# 🎓 AcaRAG Pro

### AI Chatbot for Unified Academic and Administrative Support

AcaRAG Pro is an AI-powered Retrieval-Augmented Generation (RAG) chatbot designed to provide students with instant access to academic and administrative information. The system retrieves and generates accurate responses from institutional documents such as regulations, syllabi, academic calendars, examination notifications, faculty information, and other student-related resources.

The project aims to eliminate the need for manually searching through multiple documents by delivering fast, accurate, and context-aware responses through a conversational interface.

---

## 🏆 Achievement

🥈 **Second Prize Winner – Major Project Presentation**

---

## 📸 Screenshots

![Home Interface](assets/homepage.png)

![Academic Query Response](assets/Chatbot_Response.png)



---

## 🚀 Key Features

* Retrieval-Augmented Generation (RAG) based chatbot
* Semantic document retrieval using vector embeddings
* Metadata-aware filtering for improved search relevance
* Multi-level CacheAG architecture for faster responses
* Conversational academic assistant
* Query normalization and correction
* Automated PDF and document ingestion pipeline
* Context-aware response generation
* Academic and administrative information support

---

## 💡 Innovation: CacheAG

The core innovation of AcaRAG Pro is **CacheAG**, a three-level intelligent caching framework designed to reduce retrieval latency and improve user experience.

### Exact Query Cache

Returns previously generated responses for identical queries.

### Semantic Cache

Identifies semantically similar queries using embeddings and cosine similarity to reuse relevant responses.

### Session Memory Cache

Maintains conversational context and user interactions within a session.

### Benefits

* Reduced response latency
* Lower retrieval overhead
* Improved scalability
* Better conversational continuity
* Enhanced user experience

---

## 🏗️ Working Principle

1. User submits a query.
2. The query passes through CacheAG.
3. Exact cache matching is performed.
4. Semantic similarity matching is checked.
5. Session memory context is retrieved.
6. Relevant documents are fetched from the vector database.
7. Retrieved context is processed by the RAG pipeline.
8. A context-aware response is generated and returned to the user.

---

## 🛠️ Technology Stack

### Frontend

* HTML
* CSS
* JavaScript

### Backend

* Python
* FastAPI

### AI & Retrieval

* ChromaDB
* Sentence Transformers
* Retrieval-Augmented Generation (RAG)

### Document Sources

* Academic Regulations
* Academic Calendars
* Course Syllabi
* Examination Notifications
* Faculty Information
* Library Information

---

## ⚙️ Installation

### Clone the Repository

```bash
git clone https://github.com/anvika6677/AcaRAGpro.git
cd AcaRAGpro
```

### Install Dependencies

```bash
pip install -r python-ai/requirements.txt
```

### Ingest Documents

```bash
python python-ai/ingest.py
```

### Start the Backend

```bash
cd python-ai
uvicorn app:app --host 0.0.0.0 --port 8000
```

### Launch the Frontend

Open the frontend page in your browser and begin interacting with the chatbot.

---

## 🎯 Example Queries

* What are the examination dates for IV B.Tech?
* Show the syllabus for III Year CSE.
* What are the library timings?
* Provide faculty details for the CSE department.
* What are the academic calendar events for this semester?

---

## 📈 Future Enhancements

* Voice-enabled interaction
* Multilingual support
* Mobile application deployment
* Fine-tuned institutional language model
* Real-time academic notifications
* Student portal integration

---

⭐ If you find this project useful, consider giving it a star on GitHub.
