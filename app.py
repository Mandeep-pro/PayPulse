"""
PayPulse - Transaction Tracking Application
Backend Flask Server
"""

from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from datetime import date, datetime, time, timedelta
import logging
import math
import os
import json
from models import db, Transaction, Category
from timesfm_forecasting import (
    MAX_FORECAST_DAYS,
    MODEL_NAME,
    TimesFMForecastError,
    TimesFMUnavailableError,
    forecast_daily_spending,
)

# Initialize Flask app
app = Flask(__name__)

# Configuration
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
db_path = os.path.join(BASE_DIR, 'database', 'paypulse.db')
os.makedirs(os.path.dirname(db_path), exist_ok=True)
app.config['SQLALCHEMY_DATABASE_URI'] = f"sqlite:///{db_path.replace(os.sep, '/')}"
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['JSON_SORT_KEYS'] = False

# Initialize extensions
db.init_app(app)
CORS(app)

# Create database tables
with app.app_context():
    db.create_all()

# Serve the frontend from the project root.
@app.route('/')
def index():
    return send_file(os.path.join(BASE_DIR, 'index.html'))

@app.route('/styles.css')
def styles():
    return send_file(os.path.join(BASE_DIR, 'styles.css'))

@app.route('/app.js')
def app_script():
    return send_file(os.path.join(BASE_DIR, 'app.js'))

@app.route('/plotly.min.js')
def plotly_script():
    import plotly

    plotly_path = os.path.join(
        os.path.dirname(plotly.__file__),
        'package_data',
        'plotly.min.js'
    )
    return send_file(plotly_path, mimetype='application/javascript')

# ==================== API Routes ====================

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({'status': 'ok', 'message': 'PayPulse server is running'})

@app.route('/api/transactions', methods=['GET'])
def get_transactions():
    """Get all transactions with optional filtering"""
    try:
        category_filter = request.args.get('category')
        
        query = Transaction.query
        
        if category_filter:
            query = query.filter_by(category=category_filter)
        
        transactions = query.order_by(Transaction.date.desc()).all()
        
        return jsonify({
            'success': True,
            'data': [t.to_dict() for t in transactions]
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/transactions', methods=['POST'])
def add_transaction():
    """Add a new transaction"""
    try:
        data = request.get_json()
        
        # Validate required fields
        if not data or not all(key in data for key in ['amount', 'category', 'description']):
            return jsonify({'success': False, 'error': 'Missing required fields'}), 400
        
        # Create new transaction
        transaction = Transaction(
            amount=float(data['amount']),
            category=data['category'],
            description=data['description'],
            date=datetime.fromisoformat(data.get('date', datetime.now().isoformat())),
            transaction_type=data.get('type', 'expense')
        )
        
        db.session.add(transaction)
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': 'Transaction added successfully',
            'data': transaction.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/transactions/<int:transaction_id>', methods=['GET'])
def get_transaction(transaction_id):
    """Get a specific transaction"""
    try:
        transaction = Transaction.query.get(transaction_id)
        if not transaction:
            return jsonify({'success': False, 'error': 'Transaction not found'}), 404
        
        return jsonify({'success': True, 'data': transaction.to_dict()})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/transactions/<int:transaction_id>', methods=['PUT'])
def update_transaction(transaction_id):
    """Update a transaction"""
    try:
        transaction = Transaction.query.get(transaction_id)
        if not transaction:
            return jsonify({'success': False, 'error': 'Transaction not found'}), 404
        
        data = request.get_json()
        
        if 'amount' in data:
            transaction.amount = float(data['amount'])
        if 'category' in data:
            transaction.category = data['category']
        if 'description' in data:
            transaction.description = data['description']
        if 'date' in data:
            transaction.date = datetime.fromisoformat(data['date'])
        if 'type' in data:
            transaction.transaction_type = data['type']
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': 'Transaction updated successfully',
            'data': transaction.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/transactions/<int:transaction_id>', methods=['DELETE'])
def delete_transaction(transaction_id):
    """Delete a transaction"""
    try:
        transaction = Transaction.query.get(transaction_id)
        if not transaction:
            return jsonify({'success': False, 'error': 'Transaction not found'}), 404
        
        db.session.delete(transaction)
        db.session.commit()
        
        return jsonify({'success': True, 'message': 'Transaction deleted successfully'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/statistics', methods=['GET'])
def get_statistics():
    """Get transaction statistics"""
    try:
        transactions = Transaction.query.all()
        
        if not transactions:
            return jsonify({
                'success': True,
                'data': {
                    'total_income': 0,
                    'total_expense': 0,
                    'balance': 0,
                    'transaction_count': 0,
                    'by_category': {}
                }
            })
        
        # Calculate totals
        total_income = sum(t.amount for t in transactions if t.transaction_type == 'income')
        total_expense = sum(t.amount for t in transactions if t.transaction_type == 'expense')
        balance = total_income - total_expense
        
        # Group by category
        by_category = {}
        for t in transactions:
            if t.transaction_type == 'expense':
                if t.category not in by_category:
                    by_category[t.category] = 0
                by_category[t.category] += t.amount
        
        return jsonify({
            'success': True,
            'data': {
                'total_income': round(total_income, 2),
                'total_expense': round(total_expense, 2),
                'balance': round(balance, 2),
                'transaction_count': len(transactions),
                'by_category': {k: round(v, 2) for k, v in by_category.items()}
            }
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/forecast', methods=['GET'])
def get_spending_forecast():
    """Forecast daily expenses with TimesFM 2.5."""
    raw_days = request.args.get('days', '30')
    try:
        horizon = int(raw_days)
    except (TypeError, ValueError):
        return jsonify({'success': False, 'error': 'The days parameter must be a whole number.'}), 400

    if not 1 <= horizon <= MAX_FORECAST_DAYS:
        return jsonify({
            'success': False,
            'error': f'Choose a forecast horizon from 1 to {MAX_FORECAST_DAYS} days.'
        }), 400

    today = date.today()
    history_days = 180
    history_start = today - timedelta(days=history_days)
    start_datetime = datetime.combine(history_start, time.min)
    end_datetime = datetime.combine(today, time.min)

    try:
        transactions = Transaction.query.filter(
            Transaction.transaction_type == 'expense',
            Transaction.date >= start_datetime,
            Transaction.date < end_datetime
        ).order_by(Transaction.date.asc()).all()

        if len(transactions) < 5:
            return jsonify({
                'success': False,
                'error': 'Add at least 5 expenses dated within the last 180 days before generating a forecast.'
            }), 422
        if any(not math.isfinite(transaction.amount) or transaction.amount < 0
               for transaction in transactions):
            return jsonify({
                'success': False,
                'error': 'Recent expense history contains an invalid amount. Correct those transactions before forecasting.'
            }), 422

        daily_totals = {
            history_start + timedelta(days=offset): 0.0
            for offset in range(history_days)
        }
        for transaction in transactions:
            transaction_day = transaction.date.date()
            daily_totals[transaction_day] += transaction.amount

        history = [daily_totals[history_start + timedelta(days=offset)]
                   for offset in range(history_days)]
        forecast = forecast_daily_spending(history, horizon)
        forecast_start = today

        return jsonify({
            'success': True,
            'model': MODEL_NAME,
            'horizon_days': horizon,
            'history_days': history_days,
            'history': [
                {
                    'date': (history_start + timedelta(days=offset)).isoformat(),
                    'amount': round(amount, 2)
                }
                for offset, amount in enumerate(history)
            ],
            'forecast': [
                {
                    'date': (forecast_start + timedelta(days=offset)).isoformat(),
                    **estimate
                }
                for offset, estimate in enumerate(forecast)
            ],
            'totals': {
                'amount': round(sum(item['amount'] for item in forecast), 2),
                'lower': round(sum(item['lower'] for item in forecast), 2),
                'upper': round(sum(item['upper'] for item in forecast), 2)
            }
        })
    except TimesFMUnavailableError as error:
        logging.getLogger(__name__).error("TimesFM is unavailable: %s", error)
        return jsonify({'success': False, 'error': str(error)}), 503
    except TimesFMForecastError as error:
        logging.getLogger(__name__).error("TimesFM forecast failed: %s", error)
        return jsonify({'success': False, 'error': str(error)}), 500
    except Exception:
        logging.getLogger(__name__).exception("Could not generate the spending forecast")
        return jsonify({
            'success': False,
            'error': 'The forecast could not be generated. Your transactions are unchanged; please retry.'
        }), 500

@app.route('/api/categories', methods=['GET'])
def get_categories():
    """Get all available categories"""
    try:
        categories = [
            'Food',
            'Transport',
            'Entertainment',
            'Shopping',
            'Bills',
            'Salary',
            'Freelance',
            'Investment',
            'Utilities',
            'Healthcare',
            'Education',
            'Other'
        ]
        
        return jsonify({'success': True, 'data': categories})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/export', methods=['GET'])
def export_data():
    """Export all transactions as JSON"""
    try:
        transactions = Transaction.query.all()
        data = {
            'exported_at': datetime.now().isoformat(),
            'transaction_count': len(transactions),
            'transactions': [t.to_dict() for t in transactions]
        }
        
        return jsonify({'success': True, 'data': data})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# Error handlers
@app.errorhandler(404)
def not_found(error):
    return jsonify({'success': False, 'error': 'Endpoint not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'success': False, 'error': 'Internal server error'}), 500

if __name__ == '__main__':
    app.run(
        debug=False,
        host=os.environ.get('PAYPULSE_HOST', '127.0.0.1'),
        port=int(os.environ.get('PAYPULSE_PORT', '5000')),
        threaded=True
    )
