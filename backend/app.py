from flask import Flask, request, jsonify
from flask_cors import CORS
import uuid
from database import get_users_collection, get_submissions_collection, to_dict

app = Flask(__name__)
CORS(app)

# --- Auth Routes ---

@app.route('/api/auth/signup', methods=['POST'])
def signup():
    data = request.json
    email = data.get('email')
    password = data.get('password')
    name = data.get('name')

    if not email or not password or not name:
        return jsonify({"error": "Missing fields"}), 400

    users = get_users_collection()
    existing_user = users.find({"email": email})
    if existing_user:
        return jsonify({"error": "User already exists"}), 400

    user_id = users.insert({
        "email": email,
        "password": password,
        "name": name
    })
    
    return jsonify(to_dict({"email": email, "name": name, "id": user_id})), 201

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email')
    password = data.get('password')

    users = get_users_collection()
    user = users.find({"email": email, "password": password})
    
    if not user:
        return jsonify({"error": "Invalid credentials"}), 401

    return jsonify(to_dict({"email": user[0]['email'], "name": user[0]['name']})), 200

# --- Submission Routes ---

@app.route('/api/submissions', methods=['GET'])
def list_submissions():
    email = request.args.get('email')
    submissions = get_submissions_collection()
    all_subs = submissions.find()
    
    if email:
        # Filter strictly by created_by email for surveyors
        result = [s for s in all_subs if s.get('meta', {}).get('created_by') == email]
    else:
        # No email filter (e.g. auditor/registrar/public) - see everything
        result = all_subs
        
    return jsonify(to_dict(result)), 200

@app.route('/api/submissions/<id>', methods=['GET'])
def get_submission_by_id(id):
    submissions = get_submissions_collection()
    # RealmDB find_by_id uses the internal _id (uuid.uuid4().node by default)
    # But our submissions have a meta.submission_id. 
    # Let's search by meta.submission_id for consistency with frontend
    result = submissions.find()
    submission = next((s for s in result if s.get('meta', {}).get('submission_id') == id), None)
    
    if not submission:
        return jsonify({"error": "Submission not found"}), 404
    return jsonify(to_dict(submission)), 200

@app.route('/api/submissions', methods=['POST'])
def create_or_update_submission():
    data = request.json
    submission_id = data.get('meta', {}).get('submission_id')
    
    if not submission_id:
        return jsonify({"error": "submission_id is required"}), 400

    submissions = get_submissions_collection()
    existing = submissions.find()
    match = next((s for s in existing if s.get('meta', {}).get('submission_id') == submission_id), None)

    if match:
        # Convert jmap to dict early to avoid mixing types
        match = to_dict(match)

        # Audit Trail: If status changed, log it
        old_status = match.get('meta', {}).get('status')
        new_status = data.get('meta', {}).get('status')
        if old_status != new_status:
            audit_trail = match.get('meta', {}).get('audit_trail', [])
            audit_trail.append({
                "from": old_status,
                "to": new_status,
                "ts": data.get('meta', {}).get('updated_at'),
                "note": data.get('meta', {}).get('change_note') or data.get('meta', {}).get('return_comment')
            })
            if 'meta' not in data: data['meta'] = {}
            data['meta']['audit_trail'] = audit_trail

        # Update existing
        internal_id = match.get('_id')
        submissions.update(internal_id, data)
        return jsonify(to_dict(data)), 200
    else:
        # Initialize audit trail for new submissions
        if 'meta' in data:
            data['meta']['audit_trail'] = [{
                "from": None,
                "to": data['meta'].get('status', 'DRAFT'),
                "ts": data['meta'].get('created_at'),
                "note": "Initial creation"
            }]
        submissions.insert(data)
        return jsonify(to_dict(data)), 201

@app.route('/api/submissions/<id>', methods=['DELETE'])
def delete_submission(id):
    submissions = get_submissions_collection()
    existing = submissions.find()
    match = next((s for s in existing if s.get('meta', {}).get('submission_id') == id), None)
    
    if match:
        submissions.delete(match.get('_id'))
        return jsonify({"success": True}), 200
    return jsonify({"error": "Not found"}), 404

# --- Audit & Registrar Routes ---

@app.route('/api/audit-reports', methods=['GET'])
def list_audit_reports():
    from database import get_audit_reports_collection
    reports = get_audit_reports_collection()
    return jsonify(reports.find()), 200

@app.route('/api/audit-reports/<submission_id>', methods=['GET'])
def get_audit_report(submission_id):
    from database import get_audit_reports_collection
    reports = get_audit_reports_collection()
    result = reports.find({"submission_id": submission_id})
    if result:
        return jsonify(to_dict(result[0])), 200
    return jsonify({"error": "Report not found"}), 404

@app.route('/api/audit-reports', methods=['POST'])
def save_audit_report():
    from database import get_audit_reports_collection
    data = request.json
    submission_id = data.get('submission_id')
    reports = get_audit_reports_collection()
    
    existing = reports.find({"submission_id": submission_id})
    if existing:
        reports.update(existing[0]['_id'], data)
    else:
        reports.insert(data)
    return jsonify(data), 200

@app.route('/api/registrar-records', methods=['GET'])
def list_registrar_records():
    from database import get_registrar_records_collection
    records = get_registrar_records_collection()
    return jsonify(records.find()), 200

@app.route('/api/registrar-records/<submission_id>', methods=['GET'])
def get_registrar_record(submission_id):
    from database import get_registrar_records_collection
    records = get_registrar_records_collection()
    result = records.find({"submission_id": submission_id})
    if result:
        return jsonify(to_dict(result[0])), 200
    return jsonify({"error": "Record not found"}), 404

@app.route('/api/registrar-records', methods=['POST'])
def save_registrar_record():
    from database import get_registrar_records_collection
    data = request.json
    submission_id = data.get('submission_id')
    records = get_registrar_records_collection()
    
    existing = records.find({"submission_id": submission_id})
    if existing:
        records.update(existing[0]['_id'], data)
    else:
        records.insert(data)
    return jsonify(data), 200

@app.route('/api/transparency-bundles/<submission_id>', methods=['GET'])
def get_transparency_bundle(submission_id):
    from database import get_transparency_bundles_collection
    bundles = get_transparency_bundles_collection()
    # Transparency bundles might have submission_id nested
    result = bundles.find()
    match = next((b for b in result if b.get('transparency_bundle', {}).get('submission_id') == submission_id), None)
    if match:
        return jsonify(match), 200
    return jsonify({"error": "Bundle not found"}), 404

@app.route('/api/transparency-bundles', methods=['POST'])
def save_transparency_bundle():
    from database import get_transparency_bundles_collection
    data = request.json
    submission_id = data.get('transparency_bundle', {}).get('submission_id')
    bundles = get_transparency_bundles_collection()
    
    result = bundles.find()
    match = next((b for b in result if b.get('transparency_bundle', {}).get('submission_id') == submission_id), None)
    
    if match:
        bundles.update(match['_id'], data)
    else:
        bundles.insert(data)
    return jsonify(data), 200

# --- Blockchain Demo Routes ---

@app.route('/api/blockchain/anchor', methods=['POST'])
def blockchain_anchor():
    """Simulate blockchain anchoring for a transparency bundle"""
    from blockchain_demo import anchor_to_blockchain
    data = request.json
    bundle_data = data.get('bundle_data')
    submission_id = data.get('submission_id')
    
    if not bundle_data or not submission_id:
        return jsonify({"error": "bundle_data and submission_id required"}), 400
    
    chain_anchor = anchor_to_blockchain(bundle_data, submission_id)
    return jsonify(chain_anchor), 200

@app.route('/api/blockchain/receipt/<tx_hash>', methods=['GET'])
def get_blockchain_receipt(tx_hash):
    """Get transaction receipt from demo blockchain"""
    from blockchain_demo import get_tx_receipt
    receipt = get_tx_receipt(tx_hash)
    if receipt:
        return jsonify(receipt), 200
    return jsonify({"error": "Transaction not found"}), 404

# --- Public Verification Routes ---

@app.route('/api/public/parcel/<parcel_id>', methods=['GET'])
def public_query_by_parcel(parcel_id):
    """Public query: Get latest approved submission for a parcel"""
    submissions = get_submissions_collection()
    all_subs = submissions.find()
    
    # Filter approved submissions for this parcel
    matching = [s for s in all_subs if s.get('parcel', {}).get('parcel_id') == parcel_id and s.get('meta', {}).get('status') == 'APPROVED']
    
    if not matching:
        return jsonify({"error": "No approved record found for this parcel"}), 404
    
    # Get latest by revision number
    latest = max(matching, key=lambda s: s.get('meta', {}).get('revision_number', 0))
    return jsonify(to_dict(latest)), 200

@app.route('/api/public/tx/<tx_hash>', methods=['GET'])
def public_query_by_tx(tx_hash):
    """Public query: Get submission by transaction hash"""
    from database import get_registrar_records_collection
    records = get_registrar_records_collection()
    all_records = records.find()
    
    # Find record with matching tx_hash
    match = next((r for r in all_records if r.get('chain_anchor', {}).get('tx_hash') == tx_hash), None)
    
    if not match:
        return jsonify({"error": "No record found for this transaction"}), 404
    
    # Get the submission
    submission_id = match.get('submission_id')
    submissions = get_submissions_collection()
    result = submissions.find()
    submission = next((s for s in result if s.get('meta', {}).get('submission_id') == submission_id), None)
    
    if not submission:
        return jsonify({"error": "Submission not found"}), 404
    
    return jsonify(to_dict(submission)), 200

@app.route('/api/transparency-bundles', methods=['GET'])
def list_transparency_bundles():
    """List all transparency bundles"""
    from database import get_transparency_bundles_collection
    bundles = get_transparency_bundles_collection()
    return jsonify(to_dict(bundles.find())), 200

if __name__ == '__main__':
    app.run(debug=True, port=5000)
