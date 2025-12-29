// Data storage
let people = [];
let purchases = [];

// Initialize the app
function init() {
    loadFromLocalStorage();
    renderPeople();
    updateSplitOptions();
    renderPurchases();
    updateSummary();
}

// Load data from localStorage
function loadFromLocalStorage() {
    const savedPeople = localStorage.getItem('expenseSplitter_people');
    const savedPurchases = localStorage.getItem('expenseSplitter_purchases');
    
    if (savedPeople) {
        people = JSON.parse(savedPeople);
        // Ensure balances are numbers
        people.forEach(person => {
            person.balance = parseFloat(person.balance) || 0;
        });
    }
    if (savedPurchases) purchases = JSON.parse(savedPurchases);
}

// Save data to localStorage
function saveToLocalStorage() {
    localStorage.setItem('expenseSplitter_people', JSON.stringify(people));
    localStorage.setItem('expenseSplitter_purchases', JSON.stringify(purchases));
}

// Export data to a JSON file
function exportData() {
    const data = {
        people: people,
        purchases: purchases,
        exportDate: new Date().toISOString(),
        version: '1.0'
    };
    
    const dataStr = JSON.stringify(data, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = `expense-splitter-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    alert('Data exported successfully! File: ' + link.download);
}

// Import data from a JSON file
function importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    
    input.onchange = function(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = function(event) {
            try {
                const importedData = JSON.parse(event.target.result);
                
                // Validate the imported data structure
                if (!importedData.people || !Array.isArray(importedData.people) ||
                    !importedData.purchases || !Array.isArray(importedData.purchases)) {
                    throw new Error('Invalid file format');
                }
                
                if (!confirm(`This will replace current data with imported data. 
\nPeople: ${importedData.people.length}
\nPurchases: ${importedData.purchases.length}
\nContinue?`)) {
                    return;
                }
                
                // Replace current data
                people = importedData.people;
                purchases = importedData.purchases;
                
                // Recalculate all balances
                recalculateAllBalances();
                
                saveToLocalStorage();
                renderPeople();
                updateSplitOptions();
                renderPurchases();
                updateSummary();
                
                alert(`Data imported successfully!
People: ${people.length}
Purchases: ${purchases.length}`);
                
            } catch (error) {
                alert('Error importing data: ' + error.message + '\nPlease make sure you selected a valid backup file.');
            }
        };
        reader.readAsText(file);
    };
    
    input.click();
}

// Add a new person
function addPerson() {
    const nameInput = document.getElementById('personName');
    const name = nameInput.value.trim();
    
    if (!name) {
        alert('Please enter a name');
        return;
    }
    
    if (people.some(person => person.name.toLowerCase() === name.toLowerCase())) {
        alert('This person already exists');
        return;
    }
    
    people.push({
        id: Date.now(),
        name: name,
        balance: 0
    });
    
    nameInput.value = '';
    nameInput.focus();
    saveToLocalStorage();
    renderPeople();
    updateSplitOptions();
    updateSummary();
}

// Render people list
function renderPeople() {
    const peopleList = document.getElementById('peopleList');
    const payerSelect = document.getElementById('payer');
    
    peopleList.innerHTML = '';
    payerSelect.innerHTML = '<option value="">Select payer...</option>';
    
    if (people.length === 0) {
        peopleList.innerHTML = '<p style="color: #666; text-align: center; padding: 20px;">No people added yet</p>';
        payerSelect.innerHTML = '<option value="">Add people first</option>';
        return;
    }
    
    people.forEach(person => {
        // Add to people list
        const personDiv = document.createElement('div');
        personDiv.className = 'person-item';
        const balanceClass = person.balance > 0 ? 'positive' : person.balance < 0 ? 'negative' : 'neutral';
        personDiv.innerHTML = `
            <div style="flex: 1;">
                <span class="person-name">${person.name}</span>
                <span style="margin-left: 10px; font-size: 14px;" class="${balanceClass}">
                    Balance: $${person.balance.toFixed(2)}
                </span>
            </div>
            <button onclick="deletePerson(${person.id})" class="delete-person">
                <i class="fas fa-trash"></i>
            </button>
        `;
        peopleList.appendChild(personDiv);
        
        // Add to payer dropdown
        const option = document.createElement('option');
        option.value = person.id;
        option.textContent = person.name;
        payerSelect.appendChild(option);
    });
}

// Delete a person
function deletePerson(id) {
    if (!confirm('Are you sure? This will also remove all purchases involving this person.')) {
        return;
    }
    
    // Remove person
    people = people.filter(person => person.id !== id);
    
    // Remove purchases involving this person
    purchases = purchases.filter(purchase => 
        purchase.payerId !== id && 
        !purchase.splitBetween.includes(id)
    );
    
    // Recalculate all balances from scratch
    recalculateAllBalances();
    
    saveToLocalStorage();
    renderPeople();
    renderPurchases();
    updateSplitOptions();
    updateSummary();
}

// Update split options checkboxes
function updateSplitOptions() {
    const splitOptions = document.getElementById('splitOptions');
    splitOptions.innerHTML = '';
    
    if (people.length === 0) {
        splitOptions.innerHTML = '<p style="color: #666; text-align: center; padding: 10px;">Add people first</p>';
        return;
    }
    
    people.forEach(person => {
        const div = document.createElement('div');
        div.className = 'checkbox-item';
        div.innerHTML = `
            <input type="checkbox" id="split_${person.id}" value="${person.id}" checked>
            <label for="split_${person.id}">${person.name}</label>
        `;
        splitOptions.appendChild(div);
    });
}

// Add a new purchase
function addPurchase() {
    const description = document.getElementById('description').value.trim();
    const amountInput = document.getElementById('amount').value;
    const amount = parseFloat(amountInput);
    const payerId = parseInt(document.getElementById('payer').value);
    
    // Get selected people to split between
    const selectedPeople = [];
    document.querySelectorAll('#splitOptions input[type="checkbox"]:checked').forEach(checkbox => {
        selectedPeople.push(parseInt(checkbox.value));
    });
    
    // Validation
    if (!description) {
        alert('Please enter a description');
        document.getElementById('description').focus();
        return;
    }
    
    if (!amountInput || isNaN(amount) || amount <= 0) {
        alert('Please enter a valid amount greater than 0');
        document.getElementById('amount').focus();
        return;
    }
    
    if (!payerId) {
        alert('Please select who paid');
        document.getElementById('payer').focus();
        return;
    }
    
    if (selectedPeople.length === 0) {
        alert('Please select at least one person to split between');
        return;
    }
    
    // Create purchase
    const purchase = {
        id: Date.now(),
        description: description,
        amount: amount,
        payerId: payerId,
        splitBetween: selectedPeople,
        date: new Date().toLocaleString()
    };
    
    purchases.push(purchase);
    
    // Update balances
    updateBalancesForPurchase(purchase);
    
    // Clear form
    document.getElementById('description').value = '';
    document.getElementById('amount').value = '';
    document.getElementById('description').focus();
    
    saveToLocalStorage();
    renderPurchases();
    renderPeople();
    updateSummary();
}

// Update balances for a purchase
function updateBalancesForPurchase(purchase) {
    const { amount, payerId, splitBetween } = purchase;
    
    // Check if payer is in splitBetween
    const isPayerInSplit = splitBetween.includes(payerId);
    const numberOfPeople = splitBetween.length;
    
    // Calculate how much each person should pay
    const sharePerPerson = amount / numberOfPeople;
    
    // Update each person's balance
    splitBetween.forEach(personId => {
        const person = people.find(p => p.id === personId);
        if (!person) return;
        
        if (personId === payerId) {
            // If payer is also in the split, they've already paid their share
            person.balance += (amount - sharePerPerson);
        } else {
            // Others owe money to the payer
            person.balance -= sharePerPerson;
        }
    });
    
    // If payer is NOT in splitBetween, they get the full amount back
    if (!isPayerInSplit) {
        const payer = people.find(p => p.id === payerId);
        if (payer) {
            payer.balance += amount;
        }
    }
}

// Recalculate all balances from scratch
function recalculateAllBalances() {
    // Reset all balances to 0
    people.forEach(person => {
        person.balance = 0;
    });
    
    // Recalculate based on all purchases
    purchases.forEach(purchase => {
        updateBalancesForPurchase(purchase);
    });
}

// Render purchases list
function renderPurchases() {
    const purchasesList = document.getElementById('purchasesList');
    
    if (purchases.length === 0) {
        purchasesList.innerHTML = '<p style="color: #666; text-align: center; padding: 20px;">No purchases yet</p>';
        return;
    }
    
    purchasesList.innerHTML = '';
    
    // Sort purchases by date (newest first)
    const sortedPurchases = [...purchases].sort((a, b) => b.id - a.id);
    
    sortedPurchases.forEach(purchase => {
        const payer = people.find(p => p.id === purchase.payerId);
        const splitBetweenNames = purchase.splitBetween
            .map(id => people.find(p => p.id === id)?.name)
            .filter(name => name)
            .join(', ');
        
        // Calculate share per person
        const sharePerPerson = purchase.amount / purchase.splitBetween.length;
        
        const purchaseDiv = document.createElement('div');
        purchaseDiv.className = 'purchase-item';
        purchaseDiv.innerHTML = `
            <div class="purchase-description">
                <i class="fas fa-shopping-bag" style="margin-right: 8px;"></i>
                ${purchase.description}
            </div>
            <div class="purchase-details">
                <strong style="color: #667eea;">$${purchase.amount.toFixed(2)}</strong> 
                • Paid by <strong>${payer?.name || 'Unknown'}</strong>
                • ${purchase.date}
            </div>
            <div class="purchase-details">
                <i class="fas fa-user-friends" style="margin-right: 5px;"></i>
                Split: $${sharePerPerson.toFixed(2)} each for ${purchase.splitBetween.length} people
            </div>
            <div class="purchase-split">
                <i class="fas fa-users" style="margin-right: 5px;"></i>
                ${splitBetweenNames}
            </div>
            <button onclick="deletePurchase(${purchase.id})" class="delete-purchase">
                <i class="fas fa-trash"></i> Delete Purchase
            </button>
        `;
        purchasesList.appendChild(purchaseDiv);
    });
}

// Delete a purchase
function deletePurchase(id) {
    if (!confirm('Are you sure you want to delete this purchase?')) {
        return;
    }
    
    const purchaseIndex = purchases.findIndex(p => p.id === id);
    if (purchaseIndex === -1) return;
    
    // Remove purchase
    purchases.splice(purchaseIndex, 1);
    
    // Recalculate all balances
    recalculateAllBalances();
    
    saveToLocalStorage();
    renderPurchases();
    renderPeople();
    updateSummary();
}

// Update balance summary
function updateSummary() {
    const balanceSummary = document.getElementById('balanceSummary');
    
    if (people.length === 0) {
        balanceSummary.innerHTML = '<p style="color: #666; text-align: center; padding: 10px;">Add people to see balances</p>';
        return;
    }
    
    balanceSummary.innerHTML = '';
    
    // Calculate who owes whom
    const debts = calculateDebts();
    
    if (debts.length === 0) {
        const item = document.createElement('div');
        item.className = 'balance-item neutral';
        item.innerHTML = '<i class="fas fa-check-circle"></i> All settled up!';
        balanceSummary.appendChild(item);
        return;
    }
    
    // Group debts by who owes whom
    const debtMap = {};
    
    debts.forEach(debt => {
        const key = `${debt.from}->${debt.to}`;
        if (!debtMap[key]) {
            debtMap[key] = {
                from: debt.from,
                to: debt.to,
                amount: 0
            };
        }
        debtMap[key].amount += debt.amount;
    });
    
    // Display simplified debts
    Object.values(debtMap).forEach(debt => {
        if (Math.abs(debt.amount) > 0.01) {
            const item = document.createElement('div');
            item.className = 'balance-item negative';
            item.innerHTML = `
                <i class="fas fa-hand-holding-usd"></i>
                <strong>${debt.from}</strong> owes <strong>${debt.to}</strong>: 
                $${Math.abs(debt.amount).toFixed(2)}
            `;
            balanceSummary.appendChild(item);
        }
    });
    
    // Also show individual balances
    const title = document.createElement('div');
    title.style.cssText = 'font-weight: bold; margin-top: 15px; margin-bottom: 10px; color: #555;';
    title.textContent = 'Individual Balances:';
    balanceSummary.appendChild(title);
    
    people.forEach(person => {
        if (Math.abs(person.balance) > 0.01) {
            const item = document.createElement('div');
            item.className = person.balance > 0 ? 'balance-item positive' : 'balance-item negative';
            item.innerHTML = `
                <i class="fas fa-user"></i>
                ${person.name}: $${person.balance.toFixed(2)}
                <span style="font-size: 12px; margin-left: 10px;">
                    ${person.balance > 0 ? '(is owed money)' : '(owes money)'}
                </span>
            `;
            balanceSummary.appendChild(item);
        }
    });
}

// Calculate who owes whom
function calculateDebts() {
    const debts = [];
    const peopleWithBalances = people.map(p => ({
        name: p.name,
        balance: p.balance
    })).filter(p => Math.abs(p.balance) > 0.01);
    
    // Sort by balance (negative first = owes money)
    peopleWithBalances.sort((a, b) => a.balance - b.balance);
    
    let i = 0, j = peopleWithBalances.length - 1;
    
    while (i < j) {
        const debtor = peopleWithBalances[i];
        const creditor = peopleWithBalances[j];
        const amount = Math.min(-debtor.balance, creditor.balance);
        
        if (amount > 0.01) {
            debts.push({
                from: debtor.name,
                to: creditor.name,
                amount: amount
            });
            
            debtor.balance += amount;
            creditor.balance -= amount;
            
            if (Math.abs(debtor.balance) < 0.01) i++;
            if (Math.abs(creditor.balance) < 0.01) j--;
        }
    }
    
    return debts;
}

// Add test data
function addTestData() {
    if (people.length > 0) {
        if (!confirm('This will add test data to your current data. Continue?')) {
            return;
        }
    }
    
    // Create test people if none exist
    if (people.length === 0) {
        const testPeople = ['Alice', 'Bob', 'Charlie', 'Diana'];
        testPeople.forEach(name => {
            people.push({
                id: Date.now() + Math.floor(Math.random() * 1000),
                name: name,
                balance: 0
            });
        });
    }
    
    // Add test purchases
    const testPurchases = [
        {
            description: 'Groceries',
            amount: 100,
            payerId: people[0].id,
            splitBetween: people.map(p => p.id)
        },
        {
            description: 'Restaurant dinner',
            amount: 80,
            payerId: people[1].id,
            splitBetween: people.slice(1).map(p => p.id) // All except Alice
        },
        {
            description: 'Movie tickets',
            amount: 60,
            payerId: people[2].id,
            splitBetween: [people[0].id, people[2].id, people[3].id]
        },
        {
            description: 'Gas for road trip',
            amount: 75.50,
            payerId: people[3].id,
            splitBetween: [people[1].id, people[2].id, people[3].id]
        }
    ];
    
    testPurchases.forEach(purchase => {
        purchase.id = Date.now() + Math.floor(Math.random() * 1000);
        purchase.date = new Date().toLocaleString();
        purchases.push(purchase);
        updateBalancesForPurchase(purchase);
    });
    
    saveToLocalStorage();
    renderPeople();
    updateSplitOptions();
    renderPurchases();
    updateSummary();
    
    alert('Test data added successfully!');
}

// Clear all data
function clearAllData() {
    if (confirm('Are you sure you want to clear ALL data? This cannot be undone.')) {
        people = [];
        purchases = [];
        saveToLocalStorage();
        renderPeople();
        renderPurchases();
        updateSplitOptions();
        updateSummary();
        alert('All data cleared!');
    }
}

// Show data statistics
function showStats() {
    const stats = `
        Data Statistics:
        ----------------
        People: ${people.length}
        Purchases: ${purchases.length}
        Total amount spent: $${purchases.reduce((sum, p) => sum + p.amount, 0).toFixed(2)}
        Average purchase: $${(purchases.reduce((sum, p) => sum + p.amount, 0) / Math.max(purchases.length, 1)).toFixed(2)}
        Last backup: ${localStorage.getItem('expenseSplitter_lastBackup') || 'Never'}
    `.replace(/^\s+/gm, '');
    
    alert(stats);
}

// Initialize the app when page loads
document.addEventListener('DOMContentLoaded', init);

// Add keyboard shortcuts
document.addEventListener('keydown', function(e) {
    // Ctrl+Enter to add purchase
    if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        addPurchase();
    }
    // Enter in person field to add person
    if (e.key === 'Enter' && document.activeElement.id === 'personName') {
        e.preventDefault();
        addPerson();
    }
});

// Make functions available globally
window.addPerson = addPerson;
window.addPurchase = addPurchase;
window.deletePerson = deletePerson;
window.deletePurchase = deletePurchase;
window.exportData = exportData;
window.importData = importData;
window.addTestData = addTestData;
window.clearAllData = clearAllData;
window.showStats = showStats;