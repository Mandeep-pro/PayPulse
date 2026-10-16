# PayPulse Setup Guide

## Quick Start (5 minutes)

### Step 1: Install Python Dependencies

Open PowerShell/Command Prompt in the PayPulse folder and run:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Use standard Windows Python (not MinGW/MSYS Python) so the TimesFM PyTorch backend can install.

### Step 2: Initialize Database (Optional)

To add sample data:

```powershell
python seed_data.py
```

### Step 3: Start the Backend Server

```powershell
python app.py
```

You should see:
```
* Running on http://127.0.0.1:5000
```

### Step 4: Open PayPulse in Brave

Navigate to:
```
http://127.0.0.1:5000
```

## Complete Setup Guide

### Prerequisites Check

Verify Python is installed:
```powershell
python --version
```
Required: Python 3.10 or higher

### Detailed Installation

1. **Navigate to project directory**
   ```powershell
   cd "C:\Users\DELL\OneDrive\Desktop\PayPulse"
   ```

2. **Create virtual environment (recommended)**
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

3. **Install all dependencies**
   ```powershell
   pip install -r requirements.txt
   ```

4. **Initialize sample data (optional)**
   ```powershell
   python seed_data.py
   ```

### Running the Application

**Terminal 1 - Start Backend:**
```powershell
python app.py
```

**Brave:**
- Open `http://127.0.0.1:5000`
- Select **Spending Forecast** to use TimesFM. The initial model download may take a few minutes.

## Windows-Specific Instructions

### Using PowerShell

```powershell
# Navigate to project
cd C:\Users\DELL\OneDrive\Desktop\PayPulse

# Activate environment
.\.venv\Scripts\Activate.ps1

# Install packages
pip install -r requirements.txt

# Run backend from the project root
python app.py
```

### Using Command Prompt

```cmd
cd C:\Users\DELL\OneDrive\Desktop\PayPulse

.\.venv\Scripts\activate.bat

pip install -r requirements.txt

python app.py
```

## Troubleshooting

### Issue: "pip: command not found"
**Solution:** Make sure Python is installed and added to PATH
```powershell
python -m pip --version
```

### Issue: Module not found errors
**Solution:** Ensure virtual environment is activated and all packages installed
```powershell
pip install -r requirements.txt --upgrade
```

### Issue: Port 5000 already in use
**Solution 1:** Kill the process using port 5000
```powershell
Get-Process | Where-Object {$_.Id -eq (Get-NetTCPConnection -LocalPort 5000).OwningProcess}
```

**Solution 2:** Use a different port in `app.py`:
```python
if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)  # Changed to 5001
```

### Issue: CORS errors in browser console
**Solution:** Ensure backend is running on `http://localhost:5000`
```powershell
# Check in app.js that API_BASE_URL is correct:
const API_BASE_URL = 'http://localhost:5000/api';
```

### Issue: Database file not created
The database folder and tables are created when the Flask app starts. Check the terminal for a database error and confirm the project folder is writable.

## Project Structure After Setup

```
PayPulse/
├── .venv/                  # Virtual environment (after creation)
├── app.py                  # Main Flask app
├── models.py               # Database models
├── config.py               # Configuration
├── seed_data.py            # Demo-data generator
├── index.html              # Main webpage
├── styles.css              # Styling
├── app.js                  # JavaScript logic
├── database/
│   └── paypulse.db        # SQLite database (created on first run)
├── requirements.txt       # Python dependencies
├── README.md             # Full documentation
└── SETUP_GUIDE.md        # This file
```

## Verification Steps

### 1. Check Backend Running
```powershell
# In a new terminal, while backend is running:
curl http://localhost:5000/api/health
```

Expected response:
```
{"message":"PayPulse server is running","status":"ok"}
```

### 2. Check Database
```powershell
# From project root:
python
>>> from app import app, db
>>> from models import Transaction
>>> with app.app_context():
...     print(f"Transactions: {Transaction.query.count()}")
>>> exit()
```

## First Steps After Setup

1. **Start the backend** - Keep it running
2. **Open PayPulse** - Visit `http://127.0.0.1:5000` in Brave
3. **Add a transaction** - Test the application
4. **View dashboard** - See your data visualized
5. **Generate a forecast** - Select Spending Forecast; the first TimesFM model download may take a few minutes

## Next Steps

- Explore all features on the dashboard
- Add multiple transactions
- Check the analytics section
- Export your data
- Read the full README.md for more features

## Getting Help

- Check the main README.md for complete documentation
- Review the TROUBLESHOOTING section in README.md
- Check browser console for JavaScript errors (F12)
- Check terminal for Python errors

## Environment Cleanup

To remove virtual environment (if needed):
```powershell
deactivate
Remove-Item venv -Recurse
```

---

**Setup complete! Happy tracking! 💰**
