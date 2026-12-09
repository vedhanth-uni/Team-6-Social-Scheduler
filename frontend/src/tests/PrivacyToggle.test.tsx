import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect} from 'vitest';
import {useState} from 'react';
import PrivacyToggle from '../components/PrivacyToggle';

function TestPrivacyToggle(){
    const [selectedPrivacy, setSelectedPrivacy] = useState<string[]>([]);
    return(
        <PrivacyToggle
        selectedPrivacy = {selectedPrivacy}
        setSelectedPrivacy= {setSelectedPrivacy}
        />
    )
}

describe('PrivacyToggle', ()=>{
    it('Displays all of the privacy options', ()=>{
        render(<TestPrivacyToggle/>);
        expect(screen.getByLabelText('Private')).toBeInTheDocument();
        expect(screen.getByLabelText('Close')).toBeInTheDocument();
        expect(screen.getByLabelText('Public')).toBeInTheDocument();
        expect(screen.getByLabelText('Professional')).toBeInTheDocument();

    });
    it('Initially displays none, if nothing is selected', ()=>{
        render(<TestPrivacyToggle/>);
        expect(screen.getByLabelText('Private')).not.toBeChecked();
        expect(screen.getByLabelText('Close')).not.toBeChecked();
        expect(screen.getByLabelText('Public')).not.toBeChecked();
        expect(screen.getByLabelText('Professional')).not.toBeChecked();

    });
    it('Allows multiple privacy options to be selected', ()=>{
        render(<TestPrivacyToggle/>);
        fireEvent.click(screen.getByLabelText('Private'));
        fireEvent.click(screen.getByLabelText('Professional'));
        expect(screen.getByLabelText('Private')).toBeChecked();
        expect(screen.getByLabelText('Professional')).toBeChecked();

    });
    it('Selects professional when only professional is selected', ()=>{
        render(<TestPrivacyToggle/>);
        const profSelected = screen.getByLabelText('Professional');
        fireEvent.click(profSelected);
        expect(profSelected).toBeChecked();
        expect(screen.getByLabelText('Private')).not.toBeChecked();
        expect(screen.getByLabelText('Public')).not.toBeChecked();
        expect(screen.getByLabelText('Close')).not.toBeChecked();


    });
    it('Selects public when only public is selected', ()=>{
        render(<TestPrivacyToggle/>);
        const publicSelected = screen.getByLabelText('Public');
        fireEvent.click(publicSelected);
        expect(publicSelected).toBeChecked();
        expect(screen.getByLabelText('Private')).not.toBeChecked();
        expect(screen.getByLabelText('Professional')).not.toBeChecked();
        expect(screen.getByLabelText('Close')).not.toBeChecked();


    });
    it('Selects close when only close is selected', ()=>{
        render(<TestPrivacyToggle/>);
        const closeSelected = screen.getByLabelText('Close');
        fireEvent.click(closeSelected);
        expect(closeSelected).toBeChecked();
        expect(screen.getByLabelText('Private')).not.toBeChecked();
        expect(screen.getByLabelText('Professional')).not.toBeChecked();
        expect(screen.getByLabelText('Public')).not.toBeChecked();


    });
        it('Selects private when only private is selected', ()=>{
        render(<TestPrivacyToggle/>);
        const privSelected = screen.getByLabelText('Private');
        fireEvent.click(privSelected);
        expect(privSelected).toBeChecked();
        expect(screen.getByLabelText('Close')).not.toBeChecked();
        expect(screen.getByLabelText('Professional')).not.toBeChecked();
        expect(screen.getByLabelText('Public')).not.toBeChecked();


    });

    it('Deselects a privacy option when unclicked', ()=>{
        render(<TestPrivacyToggle/>);
        const profSelected = screen.getByLabelText('Professional');
        fireEvent.click(profSelected);
        fireEvent.click(profSelected);
        expect(profSelected).not.toBeChecked();

    })
    it('Deselects multiple privacy options when unclicked', ()=>{
        render(<TestPrivacyToggle/>);
        const profSelected = screen.getByLabelText('Professional');
        const publicSelected = screen.getByLabelText('Public');
        fireEvent.click(profSelected);
        fireEvent.click(profSelected);
        fireEvent.click(publicSelected);
        fireEvent.click(publicSelected);
        expect(profSelected).not.toBeChecked();
        expect(publicSelected).not.toBeChecked();

    });
    it('Deselects the unclicked privacy options, and keeps the clicked privacy options', ()=>{
        render(<TestPrivacyToggle/>);
        const privSelected = screen.getByLabelText('Private');
        const publicSelected = screen.getByLabelText('Public');
        const closeSelected = screen.getByLabelText('Close');
        fireEvent.click(privSelected);
        fireEvent.click(privSelected);
        fireEvent.click(publicSelected);
        fireEvent.click(closeSelected);
        expect(privSelected).not.toBeChecked();
        expect(publicSelected).toBeChecked();
        expect(closeSelected).toBeChecked();

    })

})
